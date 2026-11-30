Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = appDir
nodeExe = appDir & "\bin\node.exe"
serverJs = appDir & "\server.js"
pythonExe = appDir & "\python\python.exe"

WshShell.Environment("PROCESS")("PYTHON_BIN") = pythonExe
WshShell.Environment("PROCESS")("PORT") = "8099"

cmd = """" & nodeExe & """ """ & serverJs & """"
WshShell.Run cmd, 0, True
