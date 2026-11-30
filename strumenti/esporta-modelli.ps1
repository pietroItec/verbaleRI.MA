# Esporta da Excel i PDF vuoti usati come base dall'app.
# Si rilancia solo quando cambia la revisione del modulo.
#
#   powershell -ExecutionPolicy Bypass -File strumenti\esporta-modelli.ps1 [-Xls <file.xls>] [-Uscita privato] [-Rev rev09]
#
# Produce:
#   <Uscita>\MD.001_<Rev>.pdf            pagina 1 + Allegato A (area di stampa del foglio, come "Salva con nome")
#   <Uscita>\MD.001_<Rev>_allegatoB.pdf  Allegato B (delega), fuori dall'area di stampa
# Il file Excel viene aperto in sola lettura e chiuso senza salvare.
param(
  [string]$Xls = (Join-Path $PSScriptRoot '..\MD.001_rev09 Incarico DPR462-01.xls'),
  [string]$Uscita = (Join-Path $PSScriptRoot '..\privato'),
  [string]$Rev = 'rev09',
  [string]$AreaAllegatoB = '$A$185:$AO$247'
)
$ErrorActionPreference = 'Stop'
$Xls = (Resolve-Path $Xls).Path
New-Item -ItemType Directory -Force $Uscita | Out-Null
$Uscita = (Resolve-Path $Uscita).Path

$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false
$xl.DisplayAlerts = $false
try {
  $wb = $xl.Workbooks.Open($Xls, 0, $true)
  $ws = $wb.Worksheets.Item('INCARICO')

  $principale = Join-Path $Uscita "MD.001_$Rev.pdf"
  # 0 = xlTypePDF, 0 = xlQualityStandard, IncludeDocProperties, IgnorePrintAreas = $false
  $ws.ExportAsFixedFormat(0, $principale, 0, $true, $false)
  "Esportato $principale"

  # Geometria del foglio (in punti, origine in A1): serve a estrai-campi.py per trovare i campi.
  $colonne = @(); foreach ($c in 1..45) { $colonne += [math]::Round($ws.Cells.Item(1, $c).Left, 3) }
  $righe = @(); foreach ($r in 1..260) { $righe += [math]::Round($ws.Cells.Item($r, 1).Top, 3) }
  $ps = $ws.PageSetup
  $geometria = [ordered]@{
    colonne = $colonne; righe = $righe; zoom = $ps.Zoom
    margini = @($ps.LeftMargin, $ps.TopMargin, $ps.RightMargin, $ps.BottomMargin)
    centrata = @([bool]$ps.CenterHorizontally, [bool]$ps.CenterVertically)
  }
  $geometria | ConvertTo-Json -Compress | Out-File -Encoding ascii (Join-Path $Uscita "geometria-$Rev.json")
  "Esportata geometria-$Rev.json"

  $ws.PageSetup.PrintArea = $AreaAllegatoB
  $allegatoB = Join-Path $Uscita "MD.001_${Rev}_allegatoB.pdf"
  $ws.ExportAsFixedFormat(0, $allegatoB, 0, $true, $false)
  "Esportato $allegatoB"
} finally {
  if ($wb) { $wb.Close($false) }
  $xl.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null
}
