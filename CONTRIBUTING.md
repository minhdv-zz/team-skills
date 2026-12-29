# Đóng góp skill

Ai cũng đóng góp được, cần một tài khoản GitHub. Mọi đóng góp đi qua **Pull Request** và được chủ repo duyệt trước khi gộp. Riêng skill do chính chủ repo gửi thì gộp ngay.

## Cách nhanh nhất: nhờ Claude trong Paseo

1. Cập nhật plugin: `paseo plugin update team-skills --yes`.
2. Mở trang https://minhdv-zz.github.io/team-skills/ → tab **Đóng góp** → chọn loại, điền tên hoặc đường dẫn thư mục → bấm **Copy lời nhờ Claude**.
3. Mở một cuộc chat **mới** trong Paseo (nên mở trong thư mục dự án nếu skill nằm ở `.claude/skills` của dự án) và dán lời nhờ vào. Không cần cài thêm skill nào.
4. Claude làm theo các bước trong lời nhờ: gọi cổng cục bộ của plugin (`http://127.0.0.1:47653/agent/...`) để kiểm tra, **hỏi bạn trước khi dọn** nội dung (ví dụ đường dẫn riêng), hỏi bạn đồng ý công khai, rồi gửi. Paseo sẽ hỏi quyền chạy lệnh `curl`, bạn bấm cho phép.
5. Chưa đăng nhập GitHub thì plugin mở trang `github.com/login/device`. Nhập mã hiện ra, bấm **Authorize**. Token chỉ nằm trong bộ nhớ, hết hạn sau khoảng 8 giờ. Thu hồi: https://github.com/settings/applications
6. Plugin tự tạo bản sao (nếu bạn chưa có quyền ghi), nhánh, commit và Pull Request, rồi Claude báo link.

Tên người đóng góp là tài khoản GitHub bạn đăng nhập. Vẫn cần tài khoản GitHub, và chủ repo duyệt từng Pull Request của người khác.

## Từ link GitHub

Skill hoặc addon đã nằm trên GitHub thì không cần tải về: mở tab **Đóng góp** → mục **Đóng góp bằng link GitHub** → dán link → **Tìm skill** → bấm **Đóng góp** ở mục muốn gửi.

- Nhận link cả repo, link tới một nhánh, hoặc link tới đúng thư mục skill (`https://github.com/ten/repo/tree/main/skills/ten-skill`). Repo phải công khai.
- Trang tự tìm mọi thư mục có `SKILL.md` và mọi addon Blender (`blender_manifest.toml` hoặc `bl_info`).
- Nội dung lấy đúng tại commit lúc bấm tìm, link nguồn được ghi trong Pull Request. Repo gốc sửa sau đó thì kho chung không tự đổi theo: dán lại link rồi bấm **So sánh**.
- Skill của người khác thì chỉ gửi khi giấy phép cho chia sẻ lại, và ghi đúng tên tác giả gốc.

## Cách thủ công (trên trang web)

Mở https://minhdv-zz.github.io/team-skills/ → tab **Đóng góp** → nhập tên skill → bấm **Tạo SKILL.md trên GitHub**.

Nếu bạn chưa có quyền ghi vào repo, GitHub sẽ hỏi tạo bản sao (fork). Bấm đồng ý, chỉnh nội dung, rồi bấm **Propose new file** và **Create pull request**.

## Cấu trúc một skill

```
plugins/<ten-skill>/skills/<ten-skill>/SKILL.md
```

`SKILL.md` phải bắt đầu bằng phần tiêu đề:

```
---
name: ten-skill
description: Skill làm gì và khi nào dùng
author: Tên của bạn
---

# Nội dung hướng dẫn cho Claude
```

- `name` phải **trùng tên thư mục**.
- `author` là **bắt buộc**: ghi tên bạn để mọi người biết skill của ai. Tên này hiện trên thẻ skill ở trang web.
- Tên thư mục: 2-64 ký tự gồm chữ, số, `-` hoặc `_`.
- Có thể thêm script hoặc tài liệu trong cùng thư mục `skills/<ten-skill>/`.
- Bạn **không cần** tạo `plugin.json`, `marketplace.json` hay sửa `docs/skills.json`. Bot tự tạo sau khi gộp. Muốn tiêu đề tiếng Việt đẹp hơn, hãy chỉnh `docs/skills.json` trong cùng Pull Request.

## Kiểm tra tự động

Mỗi Pull Request chạy `scripts/validate.py`:

- có `SKILL.md` với `name`, `description` và `author`, `name` trùng tên thư mục;
- không có file chạy hoặc cài đặt (`.exe`, `.dll`, `.bat`...), không file quá 5 MB;
- không có khóa, token, mật khẩu;
- các file `.json` hợp lệ.

Đường dẫn riêng như `C:\Users\ten\...` chỉ bị cảnh báo.

Kiểm tra trên máy trước khi gửi: `python scripts/validate.py`.

## Sau khi gộp

Một bot (`scripts/sync.py`, chạy qua GitHub Action) tự tạo `plugin.json`, cập nhật `marketplace.json`, `docs/skills.json` và `docs/skill-state.json`, rồi trang web hiện skill mới. Việc này mất vài phút.

## Cập nhật skill đã đóng góp

1. Sửa skill ngay trong thư mục skill trên máy (ví dụ `~/.claude/skills/<ten-skill>`).
2. Mở trang web → tab **Đóng góp**. Skill đã sửa có nút **Gửi bản mới**. Bấm vào để xem file nào thêm, sửa, xóa, rồi gửi.
3. Chủ repo duyệt (chính chủ repo gửi thì lên thẳng, không qua bước này, trừ khi kiểm tra tự động báo lỗi). Sau 1-2 phút, ai đã cài skill đó sẽ thấy nút **Cập nhật** ở tab **Skill**. Bản cũ trên máy họ được sao lưu ở `~/.team-skills/backup` trước khi thay (giữ 5 bản gần nhất mỗi skill).

Trang web so sánh theo nội dung file (`docs/skill-state.json`, do `scripts/sync.py` tạo), không cần tăng số `version`. Không sửa tay file này. Nếu trang ghi "khác bản trong kho" nghĩa là hai bên cùng đổi hoặc không rõ bản nào mới hơn: bấm **So sánh** để xem rồi tự chọn. Khi cập nhật, tên tác giả giữ theo bản trong kho.

## Addon Blender

Gửi vào repo https://github.com/minhdv-zz/team-blender-addons (xem `CONTRIBUTING.md` ở đó). Danh sách addon trên trang web tự lấy từ repo đó. Chỉ nhận addon **miễn phí và được phép chia sẻ lại**.

## Lưu ý an toàn

Skill và addon là mã/hướng dẫn chạy trên máy người cài (qua Claude, Blender, plugin Paseo). Chủ repo sẽ đọc kỹ trước khi gộp. Không gộp nội dung chưa hiểu rõ.
