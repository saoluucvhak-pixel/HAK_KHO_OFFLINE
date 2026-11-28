; Cấp phép HAK: macro bộ cài do electron-builder nạp qua build.nsis.include (package.json).
; electron-builder chỉ nạp MỘT file tùy chỉnh, nên file này tự nạp thêm build/installer.nsh của dự án nếu có
; (ví dụ trang kết thúc của PR "chế độ sử dụng"): hai bên không sửa chung file, macro không trùng tên.
; Phải dùng đường dẫn đầy đủ trong thư mục build của dự án: electron-builder cũng có sẵn một file tên "installer.nsh"
; trong thư mục include của nó, gọi theo tên ngắn sẽ nạp nhầm file đó (lỗi "macro … already exists").
; electron-builder chạy makensis với cờ coi cảnh báo là lỗi (-WX), mà "!include /NONFATAL" vẫn cảnh báo khi file không có:
; vì vậy chỉ nạp khi file thật sự tồn tại.
!ifdef BUILD_RESOURCES_DIR
  !if /FileExists "${BUILD_RESOURCES_DIR}\installer.nsh"
    !include "${BUILD_RESOURCES_DIR}\installer.nsh"
  !endif
!endif

; Cấp phép HAK: mỗi lần cài / cài lại / nâng cấp ghi một MÃ LẦN CÀI mới cạnh file exe.
; App so mã này với giấy phép đã lưu: khác mã => giấy phép của lần cài cũ không còn dùng được và app tạo yêu cầu HAK4 mới.
; (Bản portable không có file này; app dùng mã riêng lưu ở userData.)
!macro customInstall
  Push $R0
  Push $R1
  System::Call 'ole32::CoCreateGuid(g .R0)i'
  ClearErrors
  FileOpen $R1 "$INSTDIR\hak-install-id.txt" w
  IfErrors 0 +2
    Abort "Không ghi được mã lần cài của giấy phép HAK."
  FileWrite $R1 "$R0"
  FileClose $R1
  Pop $R1
  Pop $R0
!macroend

!macro customUnInstall
  Delete "$INSTDIR\hak-install-id.txt"
!macroend
