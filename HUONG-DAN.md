# THANH TÙNG TOOL — Premium

Dashboard dữ liệu Tài Xỉu với các bảng robot tách riêng TX thường và TX MD5 theo đúng API từng game. Chạy bằng Node.js 22+; `socket.io-client` được cài khi deploy để dùng cầu nối LC79 Auto Bet.

## Các điểm nâng cấp

- Sửa hiện tượng iPhone tự phóng to khi focus ô key/username/password/tiền: trường nhập dùng cỡ chữ 16px và overlay theo visual viewport khi bàn phím hiện. Vẫn giữ pinch zoom thủ công để không chặn accessibility.
- Làm mới hierarchy, focus ring, trạng thái hover/press, spacing; Admin có công tắc sáng/tối dùng chung tùy chọn với trang chính.
- Port phần điều khiển Auto Bet từ `htung_autocuoc_lc79_v18_selective_algorithm.py` trong lịch sử dự án: đăng nhập máy chủ, Socket.IO LC79 MD5, hâm nóng 5 phiên mới, ngưỡng confidence/consensus, khóa xử lý đồng thời theo session trước mọi thao tác bất đồng bộ, từ chối dữ liệu feed cũ, chặn lệnh trùng, xác nhận `bet-result`, settlement thật và tự dừng theo chốt lãi/dừng lỗ. Dùng engine Node hiện tại làm nguồn dự đoán; không nhúng nguyên bot Telegram hay token bot.
- Mật khẩu game chỉ gửi qua HTTPS và không được lưu. Token phiên LC79 được mã hóa AES-256-GCM khi lưu; khi Render khởi động lại, hệ thống tự khôi phục kết nối nhưng Auto cược luôn ở trạng thái TẮT để tránh đặt lệnh ngoài ý muốn.
- Lịch sử Admin chỉ liệt kê các phiên đã có bản ghi dự đoán, không đưa các phiên kết quả chưa từng được dự đoán vào bảng.
- Sunwin được kiểm tra nguồn theo nhịp 5 giây, có khóa request đồng thời để tránh gọi API chồng chéo.

- Bỏ hoàn toàn khung PiP nổi nội bộ trong trang. Chỉ dùng cửa sổ nổi native của trình duyệt/hệ điều hành.
- `khung-hinh-noi.js` vẽ UI bằng canvas, stream 30fps, thêm audio track câm khi AudioContext có hỗ trợ, chạy driver interval khi tab bị ẩn, đồng hồ dựa trên timestamp `Date.now()`, nhận sự kiện vào/thoát PiP và dọn tài nguyên khi destroy.
- Ưu tiên Video PiP, nhánh Safari `webkitSetPresentationMode`, sau đó Document Picture-in-Picture nếu có. Không tự tạo `div position:fixed` để giả PiP khi máy không hỗ trợ.
- Đưa BetVIP sang `https://play.betvip01.online/`. Logo hiện giữ asset BetVIP cục bộ trong source; URL công khai không cung cấp đủ tín hiệu để xác nhận một bộ logo/avatar thương hiệu chính thức, nên không thay bằng hình tìm được có nguy cơ nhầm ứng dụng.
- Thêm công tắc giao diện sáng/tối, màu nhấn theo từng game, robot panel gọn hơn, cải thiện trạng thái hover/focus và hỗ trợ reduced motion.
- Thêm nút quay lại trang chính ở đăng nhập Admin. Thông báo login chỉ hiện sau khi server xác nhận đăng nhập.
- Key mới có 12 ký tự ngẫu nhiên, metadata gói/hạn được lưu ở server và ràng buộc với mã cài đặt khi kích hoạt; mỗi API request đều gửi kèm mã cài đặt để server đối chiếu. Đây là installation binding, không phải fingerprint phần cứng bất khả giả mạo. Định dạng key HMAC cũ vẫn được giữ để tương thích.
- Nạp project adapter của Taste Skill 2.5.1 và bổ sung lệnh cài bản upstream đầy đủ.

## Chạy local

```bash
cp .env.example .env
# Thay KEY_SECRET bằng chuỗi ngẫu nhiên tối thiểu 32 ký tự
# Thay ADMIN_PASS bằng mật khẩu mạnh
PORT=3000 KEY_SECRET='your-random-secret-at-least-32-chars' ADMIN_PASS='your-strong-admin-password' node may-chu.js
```

Trang chủ: `http://localhost:3000/`  
Quản trị: `http://localhost:3000/quan-tri.html`

## Cấu hình Render

- Build command: `npm install --omit=dev` (cài `socket.io-client` cho Auto Bet)
- Start command: `node may-chu.js`
- Node: 22.12+ (Render blueprint pin `NODE_VERSION=22.12.0`)
- Environment bắt buộc: `KEY_SECRET` (ngẫu nhiên, ít nhất 32 ký tự), `ADMIN_PASS` (mật khẩu admin mạnh).
- Tuỳ chọn: `DATA_DIR` (mount persistent disk), `SUNWIN_TX_URL`, `POLL_MS` (mặc định 30000), `MIN_FETCH_GAP`, `CORS_ORIGIN` (chỉ điền nếu có tích hợp bên ngoài tin cậy).

**Quan trọng:** key mới là token ngẫu nhiên 12 ký tự, được tra cứu trong `danh-sach-key.json`; thời hạn/gói và mã thiết bị được lưu ở server. Giữ `DATA_DIR` trên persistent disk để key không mất sau khi Render khởi động lại. `KEY_SECRET` vẫn bắt buộc cho các key HMAC legacy và tác vụ bảo vệ server; đổi secret không làm mất hiệu lực các token 12 ký tự đã ghi trong cơ sở dữ liệu.

Để giữ lịch sử, kho key và mật khẩu admin sau khi Render khởi động lại, gắn persistent disk và đặt `DATA_DIR` bằng đường dẫn mount. Dịch vụ Free có thể ngủ; worker 24/24 cần instance không ngủ hoặc VPS.

## API công khai

| Endpoint | Chức năng |
|---|---|
| `GET /health` | Kiểm tra tiến trình |
| `GET /api/state?game=max789&mode=tx` | Cần header `X-TT-Key` và `X-TT-Device`; trả dự đoán, trạng thái nguồn, thống kê gọn và tối đa 12 kết quả gần nhất |
| `GET /api/predict?game=max789&mode=tx` | Cần header `X-TT-Key` và `X-TT-Device`; định dạng dự đoán JSON gọn |
| `GET /api/games` | Danh sách game và mode có API |
| `GET /api/status` | Trạng thái nguồn/worker, không trả nội dung lịch sử |
| `GET /api/version` | Phiên bản server |
| `POST /api/key/check` | Xác minh và khóa key theo installation ID, body JSON `{ "key": "...", "device_id": "..." }` |
| `GET /api/autobet/state` | Cần key + installation ID; trả trạng thái LC79 Auto của thiết bị hiện tại |
| `POST /api/autobet/login` | Nhận username/password để xác thực LC79 MD5; không lưu credentials |
| `POST /api/autobet/settings` | Lưu stake, take-profit, stop-loss, max stake phía server và persistent disk khi cấu hình |
| `POST /api/autobet/start` | Bật Auto sau xác nhận explicit; kết nối cần hoạt động và số dư đủ |
| `POST /api/autobet/stop` | Dừng gửi lệnh mới |
| `POST /api/autobet/logout` | Ngắt socket và xóa token đã mã hóa khỏi kho lưu |

`/api/history` và `/api/feed` không công khai. Admin đăng nhập tại `/quan-tri.html`; server cấp cookie HttpOnly và bảo vệ `/api/admin/history`, `/api/admin/summary`, `/api/admin/keys` và các thao tác quản trị.

## Game / API hiện có

- LC79: TX thường + TX MD5.
- MAX789: TX thường + TX MD5.
- BETVIP: TX thường + TX MD5.
- SUNWIN: TX thường. URL có thể thay bằng `SUNWIN_TX_URL` khi tunnel đổi.

Chỉ những mode có endpoint được cấu hình mới được hiển thị. Nếu API upstream lỗi, trạng thái hiện thành offline/dữ liệu cũ; không dựng phiên giả để che lỗi.

## PiP hệ thống

`khung-hinh-noi.js` tạo canvas độc lập, `captureStream(30)` và video ẩn để yêu cầu native Video PiP. Khi AudioContext được hỗ trợ, stream có thêm audio track câm. Vòng vẽ đổi sang `setInterval` 15fps khi tab ẩn; đồng hồ được tính từ timestamp, không cộng dồn frame. Safari được feature-detect qua `webkitSetPresentationMode`; Chrome/Edge có thể dùng Document Picture-in-Picture nếu Video PiP thất bại.

Không có fallback panel nổi trong trang. Nếu thiết bị/WebView không hỗ trợ bất kỳ API nào, người dùng nhận thông báo thay vì thấy một cửa sổ giả. Hỗ trợ PiP canvas khác nhau theo hệ điều hành/trình duyệt; đặc biệt iOS và trình duyệt nhúng có thể không hỗ trợ `captureStream()` hoặc PiP native. Trình duyệt phải còn chạy; web không thể bảo đảm PiP tiếp tục khi đóng hẳn trình duyệt.

## Auto Cược LC79

Auto Bet được port có chọn lọc từ `htung_autocuoc_lc79_v18_selective_algorithm.py` (v18) đã lưu trong lịch sử dự án. Luồng đang dùng engine Node `bo-dieu-phoi-thuat-toan.js` hiện tại làm nguồn dự đoán; **RealBrainUltimate/Python pro_predict chưa được port nguyên bản**. Phần thực thi dùng các thông số giao tiếp LC79 MD5 từ script: xác thực tài khoản qua `apifo88daigia.tele68.com`, lấy token lobby qua `wlb.tele68.com`, sau đó Socket.IO tới `wtxmd52.tele68.com` namespace `/txmd5` với event `new-session`, `tick-update`, `bet`, `bet-result` và `session-result`.

- Chỉ hỗ trợ **LC79 TX MD5**; không dùng cho TX thường hoặc game khác.
- Bộ khóa session được đặt trước thao tác refresh bất đồng bộ để nhiều `tick-update` không thể gửi trùng; chỉ cho phép lệnh khi feed đang live và còn mới trong giới hạn kiểm tra. Nếu nguồn không đủ mới, phiên đó được bỏ qua.
- Chỉ chạy khi người dùng nhập tài khoản, bấm bắt đầu và xác nhận hộp thoại. Sau đó máy chủ tự kết nối và có thể tiếp tục khi đóng trang, miễn là Render instance còn chạy.
- Auto cần 5 kết quả phiên mới để hâm nóng; mỗi phiên tối đa một yêu cầu cược. Dữ liệu cần đạt tối thiểu 58% confidence, 55% weighted agreement, không bị đánh dấu skip/LOCK và số dư phải đủ. Ngưỡng weighted agreement là cách ánh xạ từ bộ consensus trong script Python sang trường `agree` của engine Node, không phải tương đương 1:1 với toàn bộ model Python.
- `Đã gửi yêu cầu` chỉ có nghĩa packet được gửi từ socket; UI chỉ báo **LC79 đã nhận cược** khi event `bet-result` có bằng chứng chấp nhận. Không tự retry để tránh nhân đôi lệnh khi không rõ trạng thái.
- Lãi/lỗ lấy từ `profit/netProfit/winLoss`, số dư sau phiên hoặc payout. Lệnh thua đã được xác nhận có thể ghi nhận -stake. Nếu một lệnh thắng nhưng LC79 không gửi payout/số dư quyết toán, Auto tự dừng thay vì chạy tiếp với bộ giới hạn không còn đáng tin. Khi chạm mức chốt lãi/dừng lỗ, Auto cũng tự dừng. X2/Martingale không được bật trong bản port này.
- Tên đăng nhập và mật khẩu chỉ đi từ browser tới server qua HTTPS, password được MD5 theo giao thức cũ trước khi gọi upstream; không ghi credentials vào log/localStorage. Token phiên được mã hóa AES-256-GCM khi có AUTO_BET_STORE_SECRET và Persistent Disk; không lưu mật khẩu và không log secrets.
- Số dư được cập nhật từ `bet-result`/`session-result` mà upstream phát ra. Script cũ không cung cấp một API wallet-refresh độc lập có thể xác minh; vì vậy bản này không tự gọi endpoint số dư không rõ nguồn.

**Trạng thái kiểm chứng:** code và route đã được kiểm tra cú pháp/HTTP nội bộ, nhưng kết nối LC79, schema event thực tế và giao dịch bằng tài khoản thật chưa được kiểm chứng từ môi trường này. Trước khi bật với tiền thật, hãy xác nhận host/API còn hiệu lực và thử ở tài khoản/test mode phù hợp. API/host từ source cũ có thể thay đổi hoặc bị nhà cung cấp từ chối. Render Free có thể sleep và không phù hợp auto 24/24; cần instance luôn hoạt động nếu muốn socket duy trì liên tục. Auto-bet có thể mất tiền và không có thuật toán đảm bảo lãi hoặc giới hạn chuỗi thua.

## Bảo mật

- Không thể chặn F12/DevTools tuyệt đối ở client; mọi mã chạy trên trình duyệt đều có thể được kiểm tra. Vì vậy không xem chặn phím là lớp bảo mật. Nếu muốn giấu `bo-dieu-phoi-thuat-toan.js`, hãy đặt repository GitHub ở chế độ private; static allowlist chỉ ngăn tải file qua web Render, không thể giấu source trong một repository công khai.
- Quyền quản trị, tạo key, xác minh chữ ký và lịch sử được bảo vệ ở server.
- Static allowlist không phục vụ `may-chu.js`, `*.json` dữ liệu, `.env`, package/config nội bộ hoặc thư mục `.agents`.
- CSP hạn chế script về cùng nguồn; chỉ cho phép iframe HTTPS để hỗ trợ URL sảnh được admin cấu hình.
- Rate limit toàn API; sau 8 lần đăng nhập admin sai trong 15 phút, địa chỉ mạng bị khóa tạm 15 phút. Bộ đếm chỉ giữ trong RAM theo địa chỉ mạng; không tạo nhật ký bí mật về thao tác người dùng.

## Cấu trúc repo root

Các file runtime (`may-chu.js`, `trang-chu.html`, `quan-tri.html`, `giao-dien-chinh.css`, `giao-dien-chinh.js`, `quan-tri.js`, `cau-hinh.js`, `ban-quyen.js`, `bo-dieu-phoi-thuat-toan.js` (server-side only), logo/icon/robot, lịch sử mặc định, `package.json`, `render.yaml`) được đặt trực tiếp ở root; `socket.io-client` được cài khi deploy để phục vụ Auto Bet. `.agents/skills/` là thư mục lồng duy nhất để agent tự phát hiện hướng dẫn. Runtime Render không cài Playwright hoặc framework UI.

## Skill và công cụ phát triển

`.agents/skills/design-taste-frontend/` là adapter dự án dựa trên Taste Skill 2.5.1. Để cài toàn bộ skill upstream, bao gồm asset và browser checker, chạy `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend" -a codex --copy -y` trên máy phát triển có internet, Node 22+ và Chrome/Chromium. Chạy `./install-skills.sh` để cài thêm các công cụ phát triển. Các skill không phải dependency runtime của Render.

- Taste Skill: https://github.com/Leonxlnx/taste-skill
- Web Design Guidelines: https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines
- Awesome Design MD: https://github.com/VoltAgent/awesome-design-md (bộ sưu tập `DESIGN.md`, không phải CLI skill)
- Image to Code: https://github.com/Leonxlnx/imagegen-skills/tree/main/skills/image-to-code
- Playwright CLI: https://github.com/microsoft/playwright-cli

## Lưu phiên Auto Bet trên Render

Để không phải đăng nhập lại sau khi dịch vụ restart, cần:
1. Gắn **Persistent Disk** cho Web Service, mount tại `/var/data`.
2. Đặt `DATA_DIR=/var/data`.
3. Đặt `AUTO_BET_STORE_SECRET` là chuỗi ngẫu nhiên riêng, tối thiểu 32 ký tự. Không thay đổi secret sau khi đã lưu phiên, nếu không token cũ không thể giải mã.
4. Giữ `KEY_SECRET` ổn định. Không đưa các secret vào mã nguồn GitHub.

Token chỉ lưu ở dạng mã hóa. Sau khi khôi phục, hệ thống kết nối lại nhưng không tự bật cược; người dùng cần kiểm tra trạng thái rồi chủ động bật Auto. Nếu dùng Render Free không có Persistent Disk, dữ liệu lưu trên filesystem có thể mất khi restart và không thể đảm bảo giữ phiên.

## Ghi chú thuật toán

Không thể bảo đảm chỉ quan sát đúng 1–2 lần trên 100 phiên mà vẫn giữ nguyên các chốt bảo vệ. Backtest trên dữ liệu có sẵn của gói nguồn cho thấy engine hiện tại bỏ qua khoảng 44–71% phiên do ngưỡng tín hiệu và chốt chuỗi thua; ép số lượt quan sát xuống 1–2% sẽ đồng nghĩa buộc phát tín hiệu ở những phiên có độ tin cậy thấp. Vì vậy bản này giữ cơ chế bảo vệ thay vì giả tạo độ chắc chắn hoặc ép Auto cược chạy khi thuật toán báo rủi ro.
