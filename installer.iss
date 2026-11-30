#define MyAppName "ChatGPT Checker"
#define MyAppVersion "1.7.8"
#define MyAppPublisher "Qamify"
#define MyAppURL "https://www.qamify.co"
#define MyAppExeName "Launch-App.vbs"
#define MyAppDir "C:\Users\Samar\AppData\Local\Programs\ChatGPTChecker"

[Setup]
AppId={{A1B2C3D4-E5F6-7890-ABCD-EF1234567890}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\ChatGPTChecker
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
OutputDir=C:\Users\Samar\Desktop
OutputBaseFilename=QamifyGPTChecker_Setup_v{#MyAppVersion}
SetupIconFile={#MyAppDir}\logo.ico
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\logo.ico
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
; Core server files
Source: "{#MyAppDir}\server.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\logo.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\Launch-App.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\ChatGPTChecker.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\Start-App.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\Stop-App.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\Install-Desktop-Shortcut.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\telegram-relay.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#MyAppDir}\README.md"; DestDir: "{app}"; Flags: ignoreversion
; lib folder
Source: "{#MyAppDir}\lib\*"; DestDir: "{app}\lib"; Flags: ignoreversion recursesubdirs
; bin folder (node.exe)
Source: "{#MyAppDir}\bin\*"; DestDir: "{app}\bin"; Flags: ignoreversion recursesubdirs
; core folder (Python scripts)
Source: "{#MyAppDir}\core\*"; DestDir: "{app}\core"; Flags: ignoreversion recursesubdirs
; python folder (bundled Python runtime)
Source: "{#MyAppDir}\python\*"; DestDir: "{app}\python"; Flags: ignoreversion recursesubdirs
; public folder (web UI)
Source: "{#MyAppDir}\public\*"; DestDir: "{app}\public"; Flags: ignoreversion recursesubdirs
; node_modules
Source: "{#MyAppDir}\node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\logo.ico"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\logo.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent shellexec

[UninstallDelete]
Type: filesandordirs; Name: "{app}\logs"
