SLIME BATTLE 1.0 | 06/12/2026

1. Giải nén vào thư mục riêng, không ghi đè GameAnime.
2. Mở START_GAME.bat (Python 3 đã cài). Giữ cửa sổ CMD mở.
3. Chọn sân và bấm Bắt đầu. Tạm dừng hoặc chờ kết thúc để đổi slime.
4. Muốn đổi sân giữa trận: bấm Vị trí mới để reset rồi chọn sân.
5. Thêm file JS tương thích vào Slimes, bấm Cập nhật slime. Chỉ dùng mã nguồn tin cậy.

BA SLIME:
Flare: đánh cận chiến, Hỏa cầu 60 sát thương đầu vào, dưới hoặc bằng 50% HP +6 công đánh thường.
Aqua: đánh thường bắn đạn, Thủy pháo 42 sát thương đầu vào và giảm tốc 35% trong 2s, mỗi 8s hồi 8% HP tối đa.
Bloom: cận chiến, Mầm sinh lực hồi 12% HP tối đa khi tung và bắn đạn 35 sát thương đầu vào, mỗi 3 va chạm hợp lệ với địch hồi 6% HP tối đa.
Các kỹ năng tiêu hao 100 MP. Đạn thẳng có thể trượt mục tiêu. Sát thương tối thiểu 3.
Khắc hệ: Lửa > Cỏ > Nước > Lửa; lợi thế 1.25x, bất lợi 0.8x, cùng hệ 0.95x. Hệ số áp dụng sau giảm trừ DEF*0.4, trước làm tròn.
Sân: Trung tính; Nham thạch +10% sát thương Lửa; Hồ thủy tinh +15% hồi MP Nước; Rừng linh lực hồi thêm 1% HP tối đa/3s cho Cỏ. Sân cố định trong một trận. Giới hạn 180 giây: hòa.

CẤU TRÚC: Slimes/*.js: từng nhân vật; elements.js: bảng hệ và môi trường, helper; physics.js: lõi vật lý và sát thương; characters.js: khởi tạo; arena.js: điều phối, nền và kết quả; renderer.js: đồ họa slime/HUD; match.js: chọn đấu sĩ; loader.js + server.py: tự nạp.
Module slime đăng ký window.CHARACTER_REGISTRY[id] và window.CHARACTER_MODULES[id]. Chỉ số tương thích mẫu, element là fire/water/grass. Khi thêm hệ mới cần chỉnh bảng hệ, kiểm tra loader và render. Hook kỹ năng xem các file mẫu. Module cũ Anime không tương thích trực tiếp.

KIỂM THỬ: node --check tất cả JS, Python compile, 12 trận mô phỏng qua Node VM + Canvas giả lập hoàn tất, kiểm tra hệ số. Trình duyệt trong môi trường kiểm thử chặn localhost nên chưa kiểm tra trực quan. Chưa cân bằng thống kê, chưa đo FPS, chưa thử BAT trên Windows.
