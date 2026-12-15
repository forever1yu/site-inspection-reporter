"""Build a self-contained HTML file using only the Python standard library."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
text = (ROOT / 'src/template.html').read_text(encoding='utf-8')
for marker, relative in [
    ('STYLE', 'src/style.css'),
    ('XLSX', 'vendor/xlsx.full.min.js'),
    ('ENGINE', 'src/engine.js'),
    ('APP', 'src/app.js'),
]:
    content = (ROOT / relative).read_text(encoding='utf-8')
    if marker != 'STYLE':
        content = content.replace('</script', r'<\/script')
    text = text.replace('/*' + marker + '*/', content)
output = ROOT / 'dist/site-inspection-reporter.html'
output.parent.mkdir(exist_ok=True)
output.write_text(text, encoding='utf-8', newline='\n')
print(output.name)
