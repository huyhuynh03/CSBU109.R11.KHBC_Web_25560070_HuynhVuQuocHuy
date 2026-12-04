# Lab 5 – In-class exercises

Ba bài tập trên lớp, gộp vào **một** backend Express + MongoDB:

| Bài | Nội dung | File chính |
| --- | --- | --- |
| 1 | Chạy & quản lý app Node.js bằng PM2 (cluster mode) | [`ecosystem.config.js`](in_class/ecosystem.config.js), [`src/app.js`](in_class/src/app.js:45) |
| 2 | Cập nhật sản phẩm real-time với Socket.IO | [`src/socket.js`](in_class/src/socket.js), [`src/routes/products.js`](in_class/src/routes/products.js:73) |
| 3 | Scheduled background jobs với node-cron | [`src/jobs/`](in_class/src/jobs) |

---

## 0. Cài đặt

```bat
cd in_class
npm install
copy .env.example .env
npm run seed
```

`npm run seed` tạo 3 category, 8 product và 2 tài khoản:

- `admin@example.com` / `admin123` (admin)
- `user@example.com` / `user123` (normal)

Cần MongoDB đang chạy ở `mongodb://127.0.0.1:27017` (hoặc sửa `MONGODB_URI` trong `.env`).

Chạy thử không qua PM2:

```bat
npm start
```

- Health check: <http://localhost:4000/api/v1/health>
- Trang demo Socket.IO (Bài 2): <http://localhost:4000/demo/>

---

## 1. Bài 1 – PM2 cluster mode

### Cài PM2

```bat
npm install -g pm2
```

### Endpoint `/health`

[`src/app.js`](in_class/src/app.js:45) trả về pid của worker đã phục vụ request, uptime và `NODE_APP_INSTANCE`:

```json
{ "success": true, "pid": 46583, "uptime": 79.317458083, "instance": "2", "time": "..." }
```

### Khởi động cluster 4 instance

```bat
pm2 start ecosystem.config.js --only shop-api
pm2 list
```

Gọi `/health` nhiều lần và quan sát `pid` thay đổi giữa **tối đa 4 giá trị** – đó là load balancer của PM2 chia request cho các worker:

```bat
node scripts/health-loop.js 20
```

### `restart` vs `reload`

```bat
pm2 restart shop-api     :: giết và dựng lại TẤT CẢ worker cùng lúc -> có downtime ngắn
pm2 reload  shop-api     :: zero-downtime: lần lượt thay từng worker, worker cũ phục vụ
                         :: đến khi worker mới sẵn sàng
pm2 scale   shop-api 6   :: tăng lên 6 instance (reload để áp dụng cấu hình)
```

Kiểm chứng bằng `uptime` trong `/health`: sau `pm2 reload`, các worker có `uptime` khác nhau (được thay lần lượt); sau `pm2 restart`, tất cả cùng reset về gần 0.

### Extended requirement – Startup, Logs & Monitoring

**1. Startup + save**

```bat
pm2 start ecosystem.config.js --only shop-api
pm2 startup
:: PM2 in ra một dòng lệnh (thường cần quyền admin/sudo) -> copy và chạy y nguyên
pm2 save
```

`pm2 startup` tạo service/script để PM2 tự chạy khi máy khởi động; `pm2 save` lưu danh sách process hiện tại để PM2 khôi phục đúng những process đó sau khi reboot.

**2. pm2-logrotate**

```bat
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
pm2 set pm2-logrotate:compress true
```

Thay đổi: PM2 mặc định ghi log vào `~/.pm2/logs/*.log` và **không bao giờ xoay vòng**, nên file phình to vô hạn. `pm2-logrotate` là một module PM2 chạy như process riêng, định kỳ (mặc định mỗi ngày, hoặc khi file vượt `max_size`) **rotate** file log: đổi tên file cũ, nén lại, và xoá các file quá `retain` ngày. Nhờ vậy log không bao giờ tăng vô hạn và không làm đầy ổ đĩa.

**3. pm2 monit**

```bat
pm2 monit
```

Trong lúc gửi burst request (ví dụ `node scripts/health-loop.js 500` hoặc Postman Runner), `pm2 monit` hiển thị CPU và memory của **từng** worker trong 4 worker; có thể thấy tải được dàn đều.

**4. Crash một worker**

Express bắt lỗi throw trong handler và chỉ trả về `500`, nên cần một lỗi thực sự làm process chết:

```bat
:: chỉ trả 500, worker vẫn sống
curl http://localhost:4000/api/v1/debug/throw

:: throw trong setTimeout -> uncaught exception -> worker chết, PM2 restart đúng worker đó
curl http://localhost:4000/api/v1/debug/crash

:: tương đương process.exit(1)
curl http://localhost:4000/api/v1/debug/exit
```

Sau đó `pm2 list` cho thấy `↺` (restart count) của **một** worker tăng lên, 3 worker còn lại giữ nguyên pid và uptime. Debug route bị tắt khi `ENABLE_DEBUG_ROUTES=false`.

---

## 2. Bài 2 – Real-time product updates với Socket.IO

### Server

[`src/socket.js`](in_class/src/socket.js) bám đúng đề bài:

- `io.use()` verify JWT từ `socket.handshake.auth.token`; sai/thiếu token ⇒ `next(new Error('Authentication failed'))`.
- Mỗi user vào room riêng `user:<id>` để nhận event cá nhân (`orderStatusUpdated`).
- Room dùng chung `products` – client emit `products:join` / `products:leave` theo trang đang mở.
- Room `admins` (extended) – chỉ admin join.

Socket.IO được gắn vào **HTTP server**, không phải Express app ([`src/app.js`](in_class/src/app.js:139)):

```js
const httpServer = http.createServer(app);
const io = initSocket(httpServer);
app.set('io', io);          // controller đọc bằng req.app.get('io')
httpServer.listen(port);
```

### Broadcast từ controller

`PUT /api/v1/products/:id` ([`src/routes/products.js`](in_class/src/routes/products.js:73)):

```js
io.to(ROOMS.PRODUCTS).emit('productUpdated', { product: payload, updatedBy: req.userId });
```

### Client

Mở hai cửa sổ (một thường, một private – hai tab cùng browser dùng chung `localStorage`):

1. Cả hai đăng nhập, cả hai đang ở trang Products (đã `products:join`).
2. Một cửa sổ bấm **Rename** trên một sản phẩm → cửa sổ kia thấy tên đổi ngay, dòng nháy vàng, toast "Live update" hiện ra, không cần F5.
3. Nếu người sửa **là chính mình**, toast không hiện (`String(updatedBy) !== String(state.user.id)`).

### Extended requirement – Admin Broadcasts & Connection Health

**1. `newUserRegistered`**

`POST /api/v1/auth/register` ([`src/routes/auth.js`](in_class/src/routes/auth.js:39)) emit vào room `admins`:

```js
io.to('admins').emit('newUserRegistered', { id, fullName, email, type });
```

User thường **không** ở trong room `admins` nên không bao giờ nhận event này; chỉ các admin đang đăng nhập thấy toast "New user … just signed up as normal."

**2. Indicator Live / Reconnecting… / Offline**

Góc phải header ([`public/demo/index.html`](in_class/public/demo/index.html:13)). Trạng thái được điều khiển bởi:

| Sự kiện | Hiển thị |
| --- | --- |
| `socket.on('connect')` | 🟢 Live |
| `socket.io.on('reconnect_attempt')` | 🟠 Reconnecting… |
| `socket.on('disconnect')` | 🔴 Offline |

`reconnect_attempt` và `reconnect` nằm trên **Manager** (`socket.io`), còn `connect`/`disconnect` nằm trên socket.

**3. Reconnect tự động**

Socket.IO tự reconnect. Sau khi kết nối lại, client:

- `socket.on('connect')` chạy lại ⇒ emit `products:join` (room bị mất khi mất kết nối).
- `socket.io.on('reconnect')` ⇒ gọi lại `loadProducts()` để bù các update bị lỡ khi offline.

Thử: `pm2 stop` / `pm2 start` server, hoặc tắt mạng vài giây, rồi quan sát indicator và log.

### Lưu ý cluster mode

Theo đúng ghi chú trong đề: **Bài 2 và 3 chạy như một process đơn**.

```bat
pm2 start ecosystem.config.js --only shop-api-realtime
```

Nếu chạy `instances: 4` với Socket.IO thì cần **sticky sessions** (ví dụ `@socket.io/sticky` + `@socket.io/cluster-adapter`, hoặc Nginx `ip_hash`) và **shared adapter** (`@socket.io/redis-adapter`), nếu không handshake có thể rơi vào worker khác và `io.to(room).emit()` chỉ tới client cùng worker. Ngoài ra mỗi worker sẽ chạy cron riêng ⇒ job chạy 4 lần.

Để phòng hờ, [`src/jobs/index.js`](in_class/src/jobs/index.js:13) chỉ cho worker `NODE_APP_INSTANCE === '0'` bật cron, đúng như đề gợi ý.

---

## 3. Bài 3 – Scheduled jobs với node-cron

```bat
npm install node-cron
```

### Job 1 – Báo cáo tồn kho theo category

[`src/jobs/dailyInventoryReport.js`](in_class/src/jobs/dailyInventoryReport.js) dùng **Aggregation Framework**:

| Stage | Việc làm |
| --- | --- |
| `$group` | gom theo `categoryId`: `totalProducts` (`$sum: 1`), `totalQuantity` (`$sum: '$quantity'`), `stockValue` (`$sum: $price * $quantity`) |
| `$lookup` | nối sang collection `categories` để lấy tên |
| `$project` | đổi tên thành `category`, bỏ `_id` |
| `$sort` | sắp xếp theo tên category |

Kết quả:

```
[CRON] Running inventory report at 2026-09-25T07:50:00.003Z
[CRON] Inventory by category:
┌─────────┬──────────────┬───────────────┬────────────┬────────────┐
│ (index) │ totalProducts│ totalQuantity │ stockValue │ category   │
├─────────┼──────────────┼───────────────┼────────────┼────────────┤
│ 0       │ 3            │ 230           │ 2400000    │ 'Beverage' │
│ 1       │ 3            │ 82            │ 655099     │ 'Fruit'    │
│ 2       │ 2            │ 25            │ 310000     │ 'Food'     │
└─────────┴──────────────┴───────────────┴────────────┴────────────┘
```

Lịch chạy cấu hình qua `.env`: `CRON_INVENTORY_SCHEDULE` (`* * * * *` khi demo, `0 0 * * *` khi production).

### Job 2 – Auto-archive sản phẩm hết hàng (extended)

[`src/jobs/autoArchiveProducts.js`](in_class/src/jobs/autoArchiveProducts.js):

```js
await Product.updateMany(
  {
    status: { $ne: 'archived' },   // tài liệu cũ chưa có status vẫn được xử lý
    quantity: 0,
    updatedAt: { $lt: cutoff }      // cutoff = now - ARCHIVE_WINDOW_MINUTES
  },
  { $set: { status: 'archived' } }
);
```

- Schema `Product` có thêm `status: 'active' | 'archived'`, default `'active'`.
- Dùng `$ne: 'archived'` thay vì `status: 'active'` để không bỏ sót sản phẩm tạo trước khi có field.
- **Luôn log số lượng** kể cả khi bằng 0: `[CRON] Auto-archive: 0 product(s) archived.`

### Đăng ký job khi server start

[`src/server.js`](in_class/src/server.js:9) gọi `startAllJobs()` **sau** `await connectDB()` để job chỉ chạy khi MongoDB đã kết nối.

Mỗi `cron.schedule` có `try/catch` **riêng** – lỗi ở job báo cáo không dừng job archive và ngược lại.

### Test nhanh trên lớp

Đặt trong `.env`:

```
CRON_INVENTORY_SCHEDULE=* * * * *
CRON_ARCHIVE_SCHEDULE=* * * * *
ARCHIVE_WINDOW_MINUTES=2
```

rồi:

```bat
:: 1. đặt quantity = 0 qua API
curl -X PUT http://localhost:4000/api/v1/products/<id> ^
     -H "Authorization: Bearer <admin-token>" ^
     -H "Content-Type: application/json" ^
     -d "{\"quantity\":0}"

:: 2. chờ ~2 phút -> job archive chạy mỗi phút và chuyển status sang 'archived'
```

Không muốn chờ? Gọi trực tiếp endpoint debug:

```bat
curl -X POST http://localhost:4000/api/v1/jobs/inventory-report
curl -X POST http://localhost:4000/api/v1/jobs/auto-archive
```

---

## Cấu trúc thư mục

```
in_class/
├── ecosystem.config.js          # Bài 1: cluster 4 instance + bản single-process
├── .env.example / .env
├── public/demo/                 # Bài 2: trang demo (HTML/CSS/JS thuần)
├── scripts/health-loop.js       # Bài 1: gọi /health N lần, đếm pid
└── src/
    ├── app.js                   # Express app + /health + Socket.IO attach
    ├── server.js                # connectDB -> startAllJobs -> listen
    ├── socket.js                # Bài 2: JWT handshake, rooms, broadcast
    ├── config.js                # đọc .env
    ├── db.js
    ├── seed.js
    ├── middleware/              # auth (JWT + requireAdmin), asyncHandler, errors
    ├── models/                  # User, Category, Product, Order
    ├── routes/                  # auth, categories, products, orders, users
    └── jobs/                    # Bài 3: dailyInventoryReport, autoArchiveProducts
```

## Bảng endpoint

| Method | Path | Quyền |
| --- | --- | --- |
| GET | `/api/v1/health` | public |
| POST | `/api/v1/auth/register` | public |
| POST | `/api/v1/auth/login` | public |
| GET | `/api/v1/auth/me` | user |
| GET | `/api/v1/categories` | user |
| POST/PUT/DELETE | `/api/v1/categories/:id?` | admin |
| GET | `/api/v1/products?categoryId=&status=` | user |
| POST/PUT/DELETE | `/api/v1/products/:id?` | admin |
| POST | `/api/v1/orders` | user |
| GET | `/api/v1/orders/mine` | user |
| GET | `/api/v1/orders` | admin |
| PATCH | `/api/v1/orders/:id/status` | admin |
| PUT | `/api/v1/users/me` | user |
| POST | `/api/v1/users/me/avatar` | user |
| GET | `/api/v1/debug/crash` · `/debug/exit` · `/debug/throw` | chỉ khi `ENABLE_DEBUG_ROUTES=true` |
| POST | `/api/v1/jobs/inventory-report` · `/jobs/auto-archive` | chỉ khi `ENABLE_DEBUG_ROUTES=true` |

Xem báo cáo chi tiết và ảnh chụp minh hoạ cần thiết trong [`REPORT.md`](in_class/REPORT.md).
