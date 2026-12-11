# Cài Paseo Playground 0.4.0

Playground chạy ngay trong chat agent trên Paseo Desktop 0.20.3 cho Windows. Sprite và âm thanh đi kèm gói.

1. Giải nén ZIP vào thư mục cố định trên máy chạy Paseo. Tìm thư mục chứa file `paseo-plugin.json`.
2. Trong Paseo, vào **Settings → Plugins** và chọn host Windows chứa thư mục vừa giải nén. Mở menu **⋯ → Install from source**, dán đường dẫn đến thư mục có `paseo-plugin.json` rồi chọn **Install**. Ví dụ, dán `F:\paseo-playground-0.4.0` nếu thư mục có tên đó trên ổ F. Xóa dấu ngoặc kép ở hai đầu nếu dùng **Copy as path** trong File Explorer. Nếu giải nén ra hai thư mục lồng nhau, chọn thư mục trong có file manifest.
3. Khi Paseo hiện **Allow plugin in this app?**, chọn **Allow** để app tải Playground. Nếu chưa bật plugin trên host, hộp thoại cài đặt sẽ thông báo công tắc cần bật.
4. Mở một chat agent trên host đã cài plugin. Claude và Codex tự hiện phía trên ô nhập tin nhắn.

Có thể cài từ PowerShell nếu plugin đã được bật trên daemon đích.

```powershell
paseo plugin install "C:\duong-dan\paseo-playground-0.4.0"
paseo plugin ls paseo-playground
```

Giữ thư mục nguồn ở đường dẫn đã cài vì Paseo tham chiếu trực tiếp tới đó. Với daemon ở máy khác, giải nén và chọn thư mục trên máy chạy daemon.

Nếu máy đích đã có Playground bản cũ, dùng **Settings → Plugins → ⋯ → Remove** cho Playground rồi cài lại từ thư mục mới.

## Dùng Playground

- Bấm nút **Playground** ở góc phải khung chat để mở các điều khiển. Bấm lại vào nút hoặc nhấn `Esc` để thu gọn.
- Mở **Playground → Wardrobe** và chọn **Claude** hoặc **Codex**. Nhập tên riêng và chọn dáng, hướng nhìn, màu da, áo và mũ. Hướng **Back** hiện mặt sau của mascot. Xóa nội dung ô **Name** để dùng lại tên mặc định. **Reset** khôi phục cả tên và ngoại hình của mascot đang chọn.
- Ngoại hình được lưu theo từng mascot, dùng chung cho các chat của máy đã chỉnh. Khi cài lần đầu trên máy khác, hai mascot dùng ngoại hình gốc.
- Click trong vùng chat để quất từ vị trí con trỏ, hoặc bấm `1` cho Claude và `2` cho Codex.
- Bấm **Move mascots**, kéo từng mascot, rồi bấm **Done** hoặc `Esc`. Vị trí được lưu theo chat trên máy này. **Reset positions** đưa cả hai về hai góc dưới.
- Bấm **Sound on** để tắt âm thanh. Bấm `Esc` khi đang chơi để tắt roi.
- Khi hết HP, nhãn đổi thành **BOOSTED** và thanh xanh đếm ngược. Mascot gõ phím, tung code mẫu trong sáu giây, rồi trở lại tên cũ và hồi đầy máu. Hiệu ứng chạy trong lớp game của chat.

## Gỡ plugin

Dùng menu **⋯ → Remove** của Playground trong **Settings → Plugins**, hoặc chạy `paseo plugin remove paseo-playground` trên đúng daemon đã cài. Thư mục nguồn vẫn nằm ở nơi anh giải nén.

Mascot pixel được vẽ lại theo ảnh tham chiếu Claude Code và OpenAI Codex. Playground là dự án độc lập.
