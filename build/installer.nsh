!macro customFinishPage
  Function LaunchWarehouseApp
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd

  !define MUI_FINISHPAGE_TEXT "Bấm Hoàn tất để mở HAK Kho Offline. Khi mở lần đầu, bạn sẽ chọn dùng cho một người hoặc tạo tài khoản đăng nhập."
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE LaunchWarehouseApp
  !insertmacro MUI_PAGE_FINISH
!macroend
