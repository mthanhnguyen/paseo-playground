# Cài Paseo Playground 0.5.0

Playground yêu cầu Paseo 0.20.3 trở lên và đã được thử trên Paseo Desktop 0.20.3 cho Windows. Trước khi cài, vào **Settings → Plugins**, chọn host dùng để mở chat agent và bật plugin cho host đó.

## Cài từ registry Paseo

```powershell
paseo plugin install mthanhnguyen/playground
```

Registry cài bản gần nhất đã được Paseo duyệt. Bản cài từ registry tiếp tục dùng phiên bản được duyệt trước đó cho tới khi Paseo duyệt bản 0.5.0.

## Cài trực tiếp bản 0.5.0

Để dùng ngay bản 0.5.0 trong lúc chờ registry duyệt, cài theo tag GitHub bằng PowerShell.

```powershell
paseo plugin install git:mthanhnguyen/paseo-playground --ref v0.5.0
```

Nếu muốn cài từ thư mục cục bộ, giải nén ZIP vào một thư mục cố định trên máy chạy daemon Paseo. [Bản 0.5.0 trên GitHub](https://github.com/mthanhnguyen/paseo-playground/releases/tag/v0.5.0)

1. Trong **Settings → Plugins**, chọn host chứa thư mục đã giải nén.
2. Chọn **⋯ → Install from source**, dán đường dẫn tới thư mục có `paseo-plugin.json` rồi chọn **Install**. Nếu dùng **Copy as path** trong File Explorer, bỏ dấu ngoặc kép ở hai đầu đường dẫn.

Cũng có thể cài từ thư mục đó bằng PowerShell.

```powershell
paseo plugin install "C:\duong-dan\paseo-playground-0.5.0"
paseo plugin ls paseo-playground
```

Giữ thư mục nguồn ở đường dẫn đã cài vì Paseo tham chiếu trực tiếp tới đó. Nếu đang dùng bản cài từ thư mục cũ, dùng **Settings → Plugins → ⋯ → Remove** cho Playground rồi cài từ thư mục mới.

Sau khi cài, nếu hộp thoại **Allow plugin in this app?** hiện lên, chọn **Allow**. Mở chat agent trên host vừa cài. Claude và Codex hiện phía trên ô nhập tin nhắn theo mặc định.

## Dùng Playground

- Bấm nút **Playground** ở góc phải khung chat để mở các điều khiển. Bấm lại vào nút hoặc nhấn `Esc` để thu gọn.
- Mở **Playground → Wardrobe** và chọn **Claude** hoặc **Codex**. Nhập tên riêng và chọn dáng, hướng nhìn, màu da, áo và mũ. Hướng **Back** hiện mặt sau của mascot. Xóa nội dung ô **Name** để dùng lại tên mặc định. **Reset** trả tên, ngoại hình và kích cỡ của mascot đang chọn về mặc định.
- Trong Wardrobe, chọn **Draw a Custom mascot** để vẽ bằng bút pixel trên khung 32 × 32. Bấm **Use drawing** để thêm mascot **Custom** bên cạnh Claude và Codex. Bấm **Edit Custom drawing** để chỉnh hình đã lưu.
- Bấm **Move / resize mascots** trong menu Playground. Kéo thân mascot để đổi vị trí. Kéo một góc khung hoặc chọn mascot rồi bấm **−** hay **+** để chỉnh cỡ trong khoảng 75–300%, tùy chỗ trống trong khung chat. **Reset positions** đưa các mascot về vị trí mặc định. Bấm **Done** hoặc `Esc` để thoát.
- Nếu đã vẽ trong bản thử trước, bản này chuyển một hình đang dùng sang **Custom**. Tab **Custom** cho mở lại từng hình cũ đã lưu ở Claude hoặc Codex.
- Click trong vùng chat để quất từ vị trí con trỏ, hoặc bấm `1` cho Claude, `2` cho Codex và `3` cho Custom.
- Bấm **Sound on** để tắt âm thanh. Bấm `Esc` khi đang chơi để tắt roi.
- Khi hết HP, nhãn đổi thành **BOOSTED** và thanh xanh đếm ngược. Mascot gõ phím, tung code mẫu trong sáu giây, rồi trở lại tên cũ và hồi đầy máu. Bàn và bàn phím đổi cỡ theo mascot.

## Thiết lập dùng chung

Các chat trong cùng hồ sơ của ứng dụng dùng chung vị trí, kích cỡ và ngoại hình của từng mascot, gồm cả hình vẽ của **Custom**. Lựa chọn mascot hiển thị và trạng thái bật/tắt roi, âm thanh cũng được dùng chung. Số lượt đánh, HP và **BOOSTED** chỉ áp dụng cho phiên chơi trong từng chat.

Ở lần đầu tạo thiết lập dùng chung, Playground lấy vị trí đã chỉnh của chat đầu tiên hiển thị. Nếu chat đó dùng vị trí mặc định, Playground tìm một bố cục đã chỉnh từ bản trước. Các bản ghi vị trí cũ vẫn được giữ trên thiết bị.

## Gỡ plugin

Dùng menu **⋯ → Remove** của Playground trong **Settings → Plugins**, hoặc chạy `paseo plugin remove paseo-playground` trên đúng daemon đã cài. Thư mục nguồn vẫn nằm ở nơi anh giải nén.

Mascot pixel được vẽ lại theo ảnh tham chiếu Claude Code và OpenAI Codex. Playground là dự án độc lập.
