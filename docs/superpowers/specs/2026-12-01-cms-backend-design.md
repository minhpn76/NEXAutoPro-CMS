# NEXAuto CMS + API — thiết kế

Ngày: 2026-12-01. Repo: `~/Desktop/NEXAuto-CMS` (**private**, chưa có remote).
Nền tảng: `NEXAuto-Pro-V2/docs/BACKEND_PLAN.md`. Tài liệu này giữ nguyên hợp đồng API và quy tắc nghiệp vụ ở đó. Chỉ những chỗ khác đi mới ghi lại ở đây.

## 1. Mục đích

App NEXAuto Pro V2 hiện chạy đăng nhập, gói và bản quyền bằng dữ liệu giả lập (`MockAccountRepository`, `MockPaymentRepository`). Cần hai thứ:

- **API thật** cho app: đăng ký và đăng nhập bằng email + mật khẩu (có OTP qua email) và bằng Google; dùng thử, hạn dùng, gói, mã kích hoạt, giới thiệu.
- **CMS** cho chủ app: quản lý người dùng, gói, đơn hàng, mã kích hoạt; xem thống kê như số người dùng, số người đang dùng, đơn hàng và doanh thu.

Thị trường sắp tới là Lào và Thái Lan. Vì vậy **không dùng VietQR/SePay**, và phần thanh toán **tạm giả lập**.

## 2. Mục tiêu và giới hạn

**Có trong bản này**
- Một dự án Next.js gồm cả API `/api/v1/*` cho app và CMS `/admin/*`.
- Tài khoản: đăng ký kèm OTP, đăng nhập, Google, refresh token, quên/đổi mật khẩu, đăng xuất, xóa tài khoản.
- Bản quyền:
  - dùng thử 30 ngày, hạn dùng, VIP, vĩnh viễn;
  - tối đa 2 thiết bị mỗi tài khoản;
  - token bản quyền có ký Ed25519, để app tự kiểm tra khi không có mạng.
- Gói có giá theo nhiều loại tiền (VND, THB, LAK, USD). Đơn hàng thanh toán giả lập.
- Mã kích hoạt (admin tạo) và mã giới thiệu (người giới thiệu nhận 30% số ngày).
- CMS dùng shadcn/ui: Tổng quan (thống kê), Người dùng, Gói, Đơn hàng, Mã kích hoạt, Nhật ký thao tác.
- Phía app (repo V2):
  - `HttpAccountRepository` và `HttpPaymentRepository`;
  - Google Sign-In qua Credential Manager;
  - lưu và kiểm tra token bản quyền;
  - màn thanh toán giả lập thay cho màn QR.

**Để sau** (không làm bây giờ)
- Cổng thanh toán thật (Lào/Thái).
- Cập nhật OTA, đồng bộ cài đặt, nhận nhật ký chẩn đoán, proxy thời tiết.
- 2FA cho admin. Triển khai lên server thật.

**Tránh tuyệt đối**
- Đưa khóa bí mật, URL nội bộ hay dữ liệu người dùng vào repo V2 (public).
- Đổi hình dạng `Account` hoặc tên mã lỗi `err_*` mà app đang dùng, vì như vậy phải sửa giao diện app.
- Ghi mật khẩu, token hay OTP vào log.

## 3. Các hướng đã cân nhắc

| Hướng | Nội dung | Kết quả |
|---|---|---|
| **A. Next.js tự làm hết** | Một app Next.js: CMS + API, Postgres + Prisma, tự viết đăng nhập (Argon2id, JWT, refresh), tự kiểm Google ID token | **Đã chọn.** App chỉ gọi một API; dữ liệu, gói và thống kê ở cùng chỗ; không phụ thuộc nhà cung cấp |
| B. Next.js + Supabase | Supabase lo đăng nhập; API gói/bản quyền vẫn viết trong Next.js | Bỏ: app phải gọi 2 nơi, phụ thuộc Supabase |
| C. Firebase Auth | Firebase lo đăng nhập, dữ liệu ở chỗ khác | Bỏ: vẫn tách đôi như B mà không đỡ được gì hơn |
| Ktor (bản plan cũ) | Dùng chung Kotlin với app | Bỏ: người dùng chọn Next.js |

## 4. Công nghệ (quyết định của mình, sửa được)

- Next.js 15 (App Router, TypeScript, Route Handlers cho API, Server Actions cho CMS). Node 20+.
- PostgreSQL 16 qua `docker compose` khi chạy máy dev. ORM là Prisma.
- Giao diện CMS: Tailwind + **shadcn/ui** (Table, Card, Dialog, Form, Tabs, Badge, Sonner). Biểu đồ dùng shadcn Charts (Recharts).
- `zod` kiểm dữ liệu vào. `jose` cho JWT access (HS256) và token bản quyền (EdDSA). `@node-rs/argon2` để băm mật khẩu. `google-auth-library` để kiểm Google ID token.
- Email gửi qua Resend (`MAIL_DRIVER=resend`). Khi dev dùng `MAIL_DRIVER=console`: email chỉ in ra terminal và chỉ khi `NODE_ENV=development`.
- Test bằng Vitest. Test API chạy trên một Postgres test riêng.
- Tất cả thư viện đều MIT/Apache, dùng được cho sản phẩm đóng.

## 5. Mô hình dữ liệu (khác với BACKEND_PLAN §3)

- `users`: thêm `role (USER|ADMIN)` và `locale (vi|en|th|lo)`. `password_hash` để null với tài khoản chỉ dùng Google.
- `plans(id, code unique, name jsonb {vi,en,th,lo}, days (-1 = vĩnh viễn), active, sort)`.
- `plan_prices(plan_id, currency [VND|THB|LAK|USD], amount bigint, pk(plan_id,currency))`. Số tiền lưu theo đơn vị nhỏ nhất (VND/LAK/THB tính theo đồng, USD tính theo cent).
- `orders(id, user_id, plan_id, currency, amount, provider ['mock'], status [pending|paid|expired|cancelled|refunded], created_at, paid_at, expires_at, marked_by_admin_id null)`.
- Bỏ `payment_events` và `transfer_note` (để sau, khi có cổng thật). Bỏ `user_settings` và `app_releases` (để sau).
- Giữ nguyên: `email_otps`, `sessions`, `devices`, `licenses`, `activation_codes`, `referral_rewards`, `audit_log`.

Dữ liệu mẫu (seed) giống mock trong app:
- Các gói `month` (30 ngày), `year` (365 ngày), `lifetime`. Giá VND là 59.000 / 399.000 / 799.000. Giá THB/LAK/USD admin tự nhập trong CMS.
- Một tài khoản admin lấy từ biến môi trường `ADMIN_EMAIL` / `ADMIN_PASSWORD` (chỉ để seed, không commit).

## 6. API cho app (khác với BACKEND_PLAN §4)

- Tiền tố là `/api/v1`. Đường dẫn, body, mã lỗi và dạng `account` giữ đúng BACKEND_PLAN §4.
- Mỗi lần gọi có header `X-Device-Id` (Android ID đã băm), `X-App-Version` và `Accept-Language`. Email OTP được gửi bằng ngôn ngữ đó.
- `GET /plans?currency=` trả về `[{id, name (theo ngôn ngữ), days, price: {amount, currency}}]`. App chọn loại tiền theo ngôn ngữ đang dùng: vi→VND, th→THB, lo→LAK, en→USD. Gói chưa có giá cho loại tiền đó thì không hiện.
- `POST /orders {planId, currency}` trả về `{id, amount, currency, status:"pending", expiresAt}`.
- `POST /orders/{id}/mock-pay`: chỉ có khi `PAYMENTS_MOCK=true`. Endpoint này đánh dấu đã trả và cộng hạn theo đúng §6 bước 5 của BACKEND_PLAN (bỏ phần webhook). Trong CMS, nút "Đánh dấu đã thanh toán" chạy cùng một hàm và luôn dùng được.
- Bỏ `/webhooks/sepay`, `/settings`, `/releases/*` và `/diagnostics`.
- Bỏ `/auth/google/start|poll` (đăng nhập qua trình duyệt): máy chạy Android Auto luôn có Google Play services.

Quyết định của mình cho các chỗ BACKEND_PLAN chưa nói rõ:
- **Máy thứ 3**: đăng nhập bị từ chối với `device_limit`. App hiện câu báo; người dùng gỡ máy cũ trong app (`DELETE /devices/{id}` sau khi đăng nhập ở máy cũ), hoặc nhờ admin gỡ trong CMS.
- **Tài khoản bị khóa**: mọi lần gọi trả `account_blocked`, phiên bị thu hồi.
- **Google trùng email** với một tài khoản email/mật khẩu: gộp vào tài khoản đó (Google đã xác minh email), gắn `google_sub`.
- **Mã lỗi mới**: `device_limit`, `account_blocked`, `google_not_configured`, `plan_unavailable`. Mỗi mã có chuỗi `err_*` trong app (4 ngôn ngữ).

Phiên đăng nhập, token bản quyền (Ed25519, offline, ân hạn 3 ngày), giới hạn thiết bị, OTP, rate limit: giữ đúng BACKEND_PLAN §5, §7, §8. Rate limit chạy trong bộ nhớ của tiến trình. `ponytail:` khi chạy nhiều instance thì cần chuyển sang Redis.

## 7. CMS

- Đăng nhập tại `/admin/login`: email + mật khẩu của tài khoản có `role=ADMIN`. Phiên lưu trong cookie httpOnly có ký. Giao diện CMS chỉ có tiếng Việt.
- **Tổng quan**:
  - thẻ số: tổng người dùng; người dùng mới hôm nay / 7 ngày / 30 ngày; đang dùng thử; VIP còn hạn; vĩnh viễn; đã hết hạn; thiết bị hoạt động 7 ngày; đơn đã trả và doanh thu theo từng loại tiền;
  - biểu đồ: người đăng ký mới theo ngày, đơn đã trả theo ngày;
  - tỉ lệ đăng ký bằng email và bằng Google; người giới thiệu nhiều nhất.
- **Người dùng**:
  - bảng có tìm kiếm và lọc theo trạng thái;
  - trang chi tiết: bản quyền, thiết bị, đơn, lượt giới thiệu;
  - thao tác: cộng ngày, cấp vĩnh viễn, gỡ thiết bị, khóa/mở tài khoản.
- **Gói**: thêm, sửa, ẩn gói; tên theo 4 ngôn ngữ; giá theo từng loại tiền; thứ tự hiển thị.
- **Đơn hàng**: lọc theo trạng thái; nút "Đánh dấu đã thanh toán", "Hủy", "Hoàn tiền". Hoàn tiền thì trừ lại số ngày đã cộng.
- **Mã kích hoạt**: tạo hàng loạt (số ngày, số lượng, tiền tố); xuất CSV; thu hồi mã; xem ai đã dùng.
- **Nhật ký**: mọi thao tác của admin.

## 8. Phía app (repo V2, public)

- Thêm `HttpAccountRepository` và `HttpPaymentRepository` theo đúng interface hiện có. `App.onCreate` chọn bản mock hay bản HTTP theo `BuildConfig.API_BASE_URL`: để trống thì dùng mock.
- Giá trị lấy từ `local.properties`/Gradle property, không commit: `API_BASE_URL`, `GOOGLE_WEB_CLIENT_ID`, khóa công khai Ed25519.
- `Plan` đổi từ `priceVnd` + `@StringRes name` sang `name: String`, `amount` và `currency`. Bản mock sửa theo cho khớp.
- Màn thanh toán: bỏ QR. Thay bằng tóm tắt đơn và nút "Thanh toán (thử nghiệm)", gọi `mock-pay`.
- Google: dùng `androidx.credentials` + `googleid` (Apache-2.0) để lấy ID token rồi gọi `POST /auth/google`. Chưa cấu hình client ID thì nút báo lỗi `google_not_configured`.
- Token lưu trong DataStore, mã hóa bằng khóa Android Keystore. `LicenseRenewWorker` chạy mỗi ngày. Màn xe khóa khi token bản quyền hết hạn quá 3 ngày ân hạn.
- Chuỗi mới có đủ 4 ngôn ngữ.

## 9. Người dùng (bạn) cần chuẩn bị

- Docker Desktop (để chạy Postgres) và Node 20+.
- Google Cloud: một OAuth client loại Web (để lấy `aud`) và một client loại Android (package `com.nexautopro.v2` / `.web` + SHA-1 của khóa ký). Chưa có thì mọi phần khác vẫn chạy được.
- Resend API key, chỉ cần khi gửi email thật.

## 10. Các mốc

| Mốc | Nội dung | Xong khi |
|---|---|---|
| M1 | Khung Next.js + Prisma + docker compose; đăng ký/OTP/đăng nhập/Google/refresh/mật khẩu | Test API xanh, gọi được bằng curl |
| M2 | Bản quyền + token ký + thiết bị; gói/đơn giả lập; mã kích hoạt; giới thiệu | Test nghiệp vụ xanh (cộng ngày, vĩnh viễn, 30%, trùng mã) |
| M3 | CMS shadcn: đăng nhập admin, Tổng quan, Người dùng, Gói, Đơn, Mã, Nhật ký | Thao tác trên CMS thấy ngay trong API |
| M4 | App V2: repo HTTP, Google, token, màn thanh toán giả lập, khóa màn xe | Trên emulator: đăng ký → OTP → dùng thử → mua gói giả lập → hạn tăng; CMS thấy người dùng |

## 11. Để người làm tự quyết

- Cấu trúc thư mục bên trong Next.js. Giao diện chi tiết của từng trang CMS, miễn là dùng component shadcn.
- Cách chia Prisma migration. Tên biến môi trường phụ.
- Rate limit cụ thể cho các endpoint ngoài OTP và đăng nhập.

## 12. Bổ sung 2026-12-01: gói theo quốc gia

Người dùng duyệt: mỗi nước có bộ gói, giá và loại tiền riêng.

- **Quốc gia** (CMS quản lý): mã ISO 2 chữ (VN, TH, LA…), tên bản địa, loại tiền, bật/tắt, một nước mặc định, thứ tự.
- **Giá gói theo nước**: một dòng giá cho mỗi (gói, nước); loại tiền lấy theo nước. Nước không có giá thì gói không bán ở đó.
- **Nước của tài khoản**: lúc tạo tài khoản (email hoặc Google), app gửi nước đoán theo SIM (`X-Country`): SIM → mạng đang
  bắt → ngôn ngữ app; nước không có/không bật thì lấy nước mặc định. Admin đổi được trong CMS.
- **Khi mua gói**: màn Gia hạn có hàng chọn quốc gia (các nước đang bật), chọn sẵn nước của tài khoản; gói và giá theo nước
  đang chọn; đơn hàng lưu nước và loại tiền lúc mua. Người dùng chọn nước khác được (người dùng chấp nhận).
- **Màn đăng nhập không đổi.** Thay cho "loại tiền theo ngôn ngữ app" trước đây.
- **CMS**: trang Quốc gia; form gói nhập giá theo nước; Người dùng có cột/lọc quốc gia và đổi quốc gia; Tổng quan có người dùng
  và doanh thu theo nước.
- **Dữ liệu cũ**: giá VND → VN, THB → TH, LAK → LA, USD bỏ; tài khoản cũ → VN; đơn cũ → nước theo loại tiền.

## 13. Bổ sung 2026-12-01: chỉ Thái Lan và Lào; trang Doanh thu

- Không bán ở Việt Nam: seed chỉ có Thái Lan (mặc định) và Lào, 3 gói có giá tạm ở cả hai nước (sửa trong CMS).
- Trang **Doanh thu**: tổng tiền đã thu theo từng loại tiền (từ trước tới nay, hôm nay, 7 ngày, tháng này, số đơn, đã hoàn
  tiền), theo nước và gói, 12 tháng gần nhất. Không cộng gộp các loại tiền (chưa có tỷ giá).
