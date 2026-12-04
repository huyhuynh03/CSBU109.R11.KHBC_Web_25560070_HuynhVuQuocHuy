# Báo cáo – Lab 5 In-class exercises

**Sinh viên:** ................................  **MSSV:** ................................

**Môi trường:** Node.js ............ · MongoDB ............ · PM2 ............ · OS Windows 11

---

## Bài 1 – PM2 cluster mode

### 1.1 Kết quả `/health` với 4 worker

Lệnh:

```bat
pm2 start ecosystem.config.js --only shop-api
pm2 list
node scripts/health-loop.js 20
```

Kết quả ghi lại (dán output thực tế):

```
#01  pid=......  uptime=...s
#02  pid=......  uptime=...s
...
Distinct workers that answered: ......
```

> Quan sát: `pid` nhảy giữa **tối đa 4 giá trị** ⇒ PM2 cluster load balancer chia request
> theo round-robin cho các worker.

![pm2 list](docs/pm2-list.png)

![health loop](docs/health-loop.png)

### 1.2 `restart` vs `reload`

| Lệnh | Hành vi | Downtime | `uptime` trong `/health` |
| --- | --- | --- | --- |
| `pm2 restart shop-api` | kill toàn bộ rồi start lại | có (ngắn) | tất cả worker reset về ~0 cùng lúc |
| `pm2 reload shop-api` | thay lần lượt từng worker | không | các worker có uptime lệch nhau |

Ghi chú thực nghiệm: ................................................................

### 1.3 Startup & save

```bat
pm2 startup
:: chạy đúng dòng lệnh PM2 in ra (thường cần quyền admin)
pm2 save
```

- `pm2 startup`: đăng ký PM2 như service khởi động cùng hệ điều hành.
- `pm2 save`: ghi danh sách process hiện tại vào `~/.pm2/dump.pm2`; sau reboot PM2 đọc file này
  và dựng lại đúng các process đó với cùng số instance.
- Sau reboot, `pm2 list` vẫn hiện `shop-api` với 4 instance ⇒ đạt yêu cầu.

### 1.4 pm2-logrotate – nó thay đổi điều gì

```bat
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

PM2 ghi log vào `~/.pm2/logs/<app>-out.log` và `-error.log`. Mặc định các file này **không bao giờ
được xoay vòng**, nên một app chạy lâu sẽ làm file log phình tới hàng GB và đầy ổ đĩa.

`pm2-logrotate` là một module PM2 (chạy như process riêng trong `pm2 list`). Nó định kỳ kiểm tra
kích thước/ngày của từng file log và:

1. **rotate** – đổi tên file hiện tại (ví dụ `shop-api-out__2026-12-04_10-00-00.log`) rồi để app
   ghi tiếp vào file mới;
2. **compress** – nén file cũ thành `.gz`;
3. **retain** – xoá các file cũ hơn số ngày cấu hình (`retain 7` ⇒ giữ 7 ngày).

Nhờ vậy dung lượng log bị chặn trên và không bao giờ tăng vô hạn.

![pm2 logrotate](docs/pm2-logrotate.png)

### 1.5 `pm2 monit` dưới tải

```bat
pm2 monit
:: cửa sổ khác:
node scripts/health-loop.js 500
```

Quan sát: CPU của cả 4 worker cùng nhích lên thay vì chỉ một worker gánh toàn bộ ⇒ tải được dàn đều.
Memory của mỗi worker tăng nhẹ rồi ổn định.

![pm2 monit](docs/pm2-monit.png)

### 1.6 Crash một worker

```bat
curl http://localhost:4000/api/v1/debug/throw   :: 500, worker KHÔNG chết
curl http://localhost:4000/api/v1/debug/crash   :: uncaught exception trong setTimeout
```

Giải thích: một `throw` bên trong route handler đồng bộ được Express bắt và chuyển thành response
`500`, nên process vẫn sống. Để thực sự giết worker, lỗi phải được ném ra **ngoài** ngữ cảnh mà
Express bắt được – ví dụ trong callback của `setTimeout`, hoặc gọi `process.exit(1)`:

```js
setTimeout(() => { throw new Error('boom'); }, 0);   // uncaught exception -> worker exits
setTimeout(() => process.exit(1), 0);                // hoặc thoát tường minh
```

Sau khi gọi, `pm2 list` cho thấy cột `↺` của **một** worker tăng thêm 1, 3 worker còn lại giữ nguyên
pid và uptime ⇒ PM2 chỉ restart worker bị chết, phần còn lại của hệ thống không bị ảnh hưởng.

![pm2 restart count](docs/pm2-crash.png)

---

## Bài 2 – Socket.IO real-time updates

### 2.1 Handshake authentication

[`src/socket.js`](in_class/src/socket.js:26) chặn mọi kết nối không có JWT hợp lệ:

```js
io.use((socket, next) => {
  const decoded = jwt.verify(socket.handshake.auth.token, config.jwtSecret);
  socket.userId = decoded.id;
  socket.userType = decoded.type;
  next();
});
```

Thử với token sai → server trả `connect_error: "Authentication failed: invalid or expired token"`,
client hiển thị toast lỗi và indicator chuyển **Offline**.

### 2.2 Phòng (rooms)

| Room | Ai ở trong | Dùng cho |
| --- | --- | --- |
| `user:<id>` | chính user đó | `orderStatusUpdated` |
| `products` | client đang mở trang Products | `productUpdated`, `productDeleted` |
| `admins` | mọi admin đang online | `newUserRegistered` |

### 2.3 Kết quả broadcast

Hai cửa sổ: cửa sổ A là admin sửa sản phẩm, cửa sổ B là user thường đang xem Products.

- Cửa sổ B: dòng sản phẩm đổi tên ngay, nháy vàng, toast **Live update** – không cần F5.
- Cửa sổ A (người thực hiện): dữ liệu cập nhật nhưng **không** có toast, vì
  `updatedBy` trùng với id của chính mình.
- User **không** mở trang Products (đã `products:leave`) không nhận được event ⇒ đúng thiết kế
  "chỉ người đang xem trang mới cần update".

![two windows live update](docs/socket-live-update.png)

### 2.4 Extended – `newUserRegistered`

Đăng ký một tài khoản mới bằng `POST /api/v1/auth/register`:

```bat
curl -X POST http://localhost:4000/api/v1/auth/register ^
  -H "Content-Type: application/json" ^
  -d "{\"fullName\":\"tnguyen\",\"email\":\"tnguyen@gmail.com\",\"password\":\"123456\"}"
```

- Admin đang đăng nhập: toast *"tnguyen (tnguyen@gmail.com) just signed up as normal."*
- User thường: **không** nhận được gì (không nằm trong room `admins`).

![new user event](docs/socket-new-user.png)

### 2.5 Extended – Indicator Live / Reconnecting… / Offline

| Trạng thái | Sự kiện | Màu |
| --- | --- | --- |
| Live | `socket.on('connect')` | xanh lá |
| Reconnecting… | `socket.io.on('reconnect_attempt')` | cam |
| Offline | `socket.on('disconnect')` | đỏ |

Lưu ý: `reconnect_attempt` / `reconnect` nằm trên **Manager** (`socket.io`), còn `connect` /
`disconnect` nằm trên socket.

### 2.6 Extended – Reconnect tự động

Khi mất kết nối rồi có lại:

1. `socket.on('connect')` chạy lại ⇒ emit `products:join` (room bị mất khi ngắt kết nối).
2. `socket.io.on('reconnect')` ⇒ gọi `loadProducts()` để bù các update bị lỡ trong lúc offline.

Thử bằng `pm2 stop shop-api-realtime` rồi `pm2 start shop-api-realtime`: indicator đi
**Offline → Reconnecting… → Live**, log ghi "Reconnected - reloading lists".

![reconnect](docs/socket-reconnect.png)

### 2.7 Vì sao Bài 2 & 3 chạy một process

- **Socket.IO:** với `instances: 4`, HTTP long-polling handshake có thể rơi vào worker A còn các
  request sau vào worker B ⇒ cần **sticky sessions** (`@socket.io/sticky`, hoặc Nginx `ip_hash`).
  Thêm nữa `io.to(room).emit()` chỉ tới client đang nối vào **cùng** worker ⇒ cần **shared adapter**
  (`@socket.io/redis-adapter`) để broadcast xuyên worker.
- **node-cron:** mỗi worker có đồng hồ riêng ⇒ 4 worker = job chạy 4 lần.
  Trong production chỉ nên start cron ở một instance:
  `if (process.env.NODE_APP_INSTANCE === '0') { ... }` – đã cài đặt trong
  [`src/jobs/index.js`](in_class/src/jobs/index.js:13).

---

## Bài 3 – node-cron scheduled jobs

### 3.1 Báo cáo tồn kho theo category

Chạy với `CRON_INVENTORY_SCHEDULE=* * * * *`:

```
[CRON] Running inventory report at 2026-12-04T03:15:00.002Z
[CRON] Inventory by category:
┌─────────┬──────────────┬───────────────┬────────────┬────────────┐
│ (index) │ totalProducts│ totalQuantity │ stockValue │ category   │
├─────────┼──────────────┼───────────────┼────────────┼────────────┤
│ 0       │ 3            │ 230           │ 2400000    │ 'Beverage' │
│ 1       │ 3            │ 82            │ 655099     │ 'Fruit'    │
│ 2       │ 2            │ 25            │ 310000     │ 'Food'     │
└─────────┴──────────────┴───────────────┴────────────┴────────────┘
```

Pipeline ([`src/jobs/dailyInventoryReport.js`](in_class/src/jobs/dailyInventoryReport.js:15)):

| Stage | Nội dung |
| --- | --- |
| `$group` | `_id: '$categoryId'`, `totalProducts: $sum 1`, `totalQuantity: $sum '$quantity'`, `stockValue: $sum ($price × $quantity)` |
| `$lookup` | `from: categories`, `localField: _id`, `foreignField: _id` |
| `$project` | `category: $category.name`, bỏ `_id`, giữ 3 số liệu |
| `$sort` | `{ category: 1 }` |

Đúng yêu cầu: **mỗi category một dòng**, gồm `category`, `totalProducts`, `totalQuantity`, `stockValue`.

![cron inventory](docs/cron-inventory.png)

### 3.2 Extended – Auto-archive sản phẩm hết hàng

- Thêm field `status: 'active' | 'archived'`, default `'active'` vào [`src/models/Product.js`](in_class/src/models/Product.js:14).
- Job thứ hai chạy mỗi giờ, archive mọi product **active (hoặc chưa có status)** với
  `quantity === 0` và `updatedAt` cũ hơn `ARCHIVE_WINDOW_MINUTES` (mặc định 1440 phút = 24 giờ):

```js
await Product.updateMany(
  { status: { $ne: 'archived' }, quantity: 0, updatedAt: { $lt: cutoff } },
  { $set: { status: 'archived' } }
);
```

Dùng `$ne: 'archived'` thay vì `status: 'active'` để các document tạo **trước khi có field** vẫn
được xử lý (không phải backfill trước).

- **Luôn log số lượng**, kể cả 0:
  `[CRON] Auto-archive: 0 product(s) archived.`
  → một job im lặng là job không thể debug.

```
[CRON] Running auto-archive at 2026-12-04T03:17:00.002Z
[CRON] Auto-archive: 1 product(s) archived.
```

- **Cô lập lỗi:** mỗi `cron.schedule` có `try/catch` riêng, nên nếu job báo cáo ném lỗi thì job
  archive vẫn chạy bình thường ở tick kế tiếp (và ngược lại).

### 3.3 Test 2 phút trên lớp

`.env`:

```
CRON_INVENTORY_SCHEDULE=* * * * *
CRON_ARCHIVE_SCHEDULE=* * * * *
ARCHIVE_WINDOW_MINUTES=2
```

1. `PUT /api/v1/products/:id` đặt `quantity = 0`.
2. Chờ ~2 phút (job chạy mỗi phút, cửa sổ 2 phút).
3. `GET /api/v1/products/:id` ⇒ `status: "archived"`.

![archived product](docs/cron-archive.png)

---

## Tổng kết

| Yêu cầu | Trạng thái | Nơi cài đặt |
| --- | --- | --- |
| `/health` trả pid/uptime | ✅ | [`src/app.js`](in_class/src/app.js:45) |
| ecosystem 4 instance cluster | ✅ | [`ecosystem.config.js`](in_class/ecosystem.config.js:5) |
| restart vs reload | ✅ | mục 1.2 |
| pm2 startup + save | ✅ | mục 1.3 |
| pm2-logrotate + giải thích | ✅ | mục 1.4 |
| pm2 monit dưới tải | ✅ | mục 1.5 |
| crash 1 worker, PM2 tự restart | ✅ | [`src/app.js`](in_class/src/app.js:60) |
| Socket.IO JWT handshake | ✅ | [`src/socket.js`](in_class/src/socket.js:26) |
| Room `products` + join/leave | ✅ | [`src/socket.js`](in_class/src/socket.js:44) |
| Broadcast từ controller PUT | ✅ | [`src/routes/products.js`](in_class/src/routes/products.js:73) |
| Client CDN + connect/disconnect | ✅ | [`public/demo/app.js`](in_class/public/demo/app.js:151) |
| `newUserRegistered` chỉ tới admin | ✅ | [`src/routes/auth.js`](in_class/src/routes/auth.js:39) |
| Indicator Live/Reconnecting/Offline | ✅ | [`public/demo/app.js`](in_class/public/demo/app.js:143) |
| Reconnect + re-fetch + re-join | ✅ | [`public/demo/app.js`](in_class/public/demo/app.js:190) |
| Aggregation report theo category | ✅ | [`src/jobs/dailyInventoryReport.js`](in_class/src/jobs/dailyInventoryReport.js:15) |
| `status` field + auto-archive | ✅ | [`src/jobs/autoArchiveProducts.js`](in_class/src/jobs/autoArchiveProducts.js:14) |
| Log count kể cả 0 | ✅ | [`src/jobs/autoArchiveProducts.js`](in_class/src/jobs/autoArchiveProducts.js:28) |
| try/catch riêng cho từng job | ✅ | [`src/jobs/`](in_class/src/jobs) |
| Test cửa sổ 2 phút | ✅ | mục 3.3 |
