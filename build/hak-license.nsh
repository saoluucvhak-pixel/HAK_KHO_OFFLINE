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
; Trang chọn kiểu cài: CÀI MỚI hay CẬP NHẬT (giữ dữ liệu). Kết quả ghi vào "hak-install-mode.txt" cạnh file exe để app đối chiếu
; thông tin công ty của giấy phép với dữ liệu trên máy:
;   cài mới   → thông tin công ty trong app lấy đúng theo giấy phép (dữ liệu đã gắn công ty khác thì app không mở)
;   cập nhật → đối chiếu mã số thuế giấy phép với dữ liệu trên máy; khác thì app đề nghị cấp phép lại và nêu rõ lý do
; Cài im lặng (/S) không hiện trang: mặc định "cập nhật" nếu thư mục cài đã có mã lần cài, ngược lại "cài mới".
; Biến khai báo ở đầu file; hàm và trang chỉ được chèn trong macro để chắc chắn MUI2 / LogicLib đã nạp.
; Lượt dựng bản gỡ cài đặt (BUILD_UNINSTALLER) không chứa phần cài nên các biến sẽ "khai báo mà không dùng" → cảnh báo 6001 bị coi là lỗi (-WX).
; Vì vậy chỉ khai báo ở lượt dựng bộ cài.
!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh
  !include LogicLib.nsh
  Var HakMode
  Var HakRadioNew
  Var HakRadioUpdate
!endif

; Nhận biết nâng cấp TRƯỚC khi bộ gỡ cài đặt của bản cũ chạy: electron-builder gỡ bản cũ rồi mới cài, mà bộ gỡ của các bản trước xóa
; hak-install-id.txt nên lúc customInstall chạy file này không còn. Registry InstallLocation (có từ lần cài trước) vẫn còn ở bước khởi tạo.
!macro customInit
  ${If} $HakMode == ""
    Push $R0
    ReadRegStr $R0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R0 != ""
      StrCpy $HakMode "update"
    ${EndIf}
    Pop $R0
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  Function HakModePage
    ${If} ${Silent}
      Abort
    ${EndIf}
    ${If} $HakMode == ""
      IfFileExists "$INSTDIR\hak-install-id.txt" 0 +3
        StrCpy $HakMode "update"
        Goto +2
      StrCpy $HakMode "new"
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "Kiểu cài đặt" "Chọn cài mới hay cập nhật bản đang dùng."
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateLabel} 0 0 100% 28u "Cài mới: thông tin công ty trong ứng dụng lấy đúng theo giấy phép HAK.$\r$\nCập nhật: giữ dữ liệu hiện có; ứng dụng đối chiếu mã số thuế của giấy phép với dữ liệu trên máy."
    Pop $0
    ${NSD_CreateRadioButton} 0 38u 100% 12u "Cài mới"
    Pop $HakRadioNew
    ${NSD_CreateRadioButton} 0 54u 100% 12u "Cập nhật (giữ dữ liệu hiện có)"
    Pop $HakRadioUpdate
    ${If} $HakMode == "update"
      ${NSD_Check} $HakRadioUpdate
    ${Else}
      ${NSD_Check} $HakRadioNew
    ${EndIf}
    nsDialogs::Show
  FunctionEnd

  Function HakModeLeave
    ${NSD_GetState} $HakRadioUpdate $0
    ${If} $0 == ${BST_CHECKED}
      StrCpy $HakMode "update"
    ${Else}
      StrCpy $HakMode "new"
    ${EndIf}
  FunctionEnd

  Page custom HakModePage HakModeLeave
!macroend

; Cấp phép HAK: mỗi lần cài / cài lại / nâng cấp ghi một MÃ LẦN CÀI mới cạnh file exe (và kiểu cài đã chọn).
; App so mã này với giấy phép đã lưu: khác mã => giấy phép của lần cài cũ không còn dùng được và app tạo yêu cầu HAK4 mới.
; (Bản portable không có các file này; app dùng mã riêng lưu ở userData.)
!macro customInstall
  Push $R0
  Push $R1
  ; cài im lặng không qua trang chọn: suy ra từ việc thư mục cài đã có mã lần cài hay chưa (đọc TRƯỚC khi ghi mã mới)
  ${If} $HakMode == ""
    IfFileExists "$INSTDIR\hak-install-id.txt" 0 +3
      StrCpy $HakMode "update"
      Goto +2
    StrCpy $HakMode "new"
  ${EndIf}
  ClearErrors
  FileOpen $R1 "$INSTDIR\hak-install-mode.txt" w
  IfErrors 0 +2
    Abort "Không ghi được kiểu cài đặt của giấy phép HAK."
  FileWrite $R1 "$HakMode"
  FileClose $R1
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
  ; gỡ để NÂNG CẤP (--updated) thì giữ hai file này: bản cài mới cần biết đây là cập nhật rồi tự ghi đè bằng mã lần cài mới
  ${IfNot} ${isUpdated}
    Delete "$INSTDIR\hak-install-id.txt"
    Delete "$INSTDIR\hak-install-mode.txt"
  ${EndIf}
!macroend
