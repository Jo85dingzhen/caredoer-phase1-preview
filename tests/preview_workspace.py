"""Loopback-only workspace with synthetic data, no cloud scripts or credentials."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
from tempfile import TemporaryDirectory
import shutil

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / 'caredodo'

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass

if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        for asset in ['app.js','styles.css','career.js','data.js','requests.js','intake-client.js']:
            if asset != 'app.js':
                shutil.copy(WEB / asset, folder)
                continue
            # Keep all test-only language out of the real site.
            app = (WEB / asset).read_text()
            for src, dest in [
                ('非医疗生活支持 · 正式模式','非医疗生活支持 · 本机模拟'),
                ('Non-medical support · Production','Local demo'),
                ('退出登录','重置演示'), ('Sign out','Reset demo'),
                ('我们会保存需求以便跟进。','本机演示不保存资料。'),
                ('We save your request for follow-up.', 'This demo does not save requests.'),
                ('需求已提交','模拟提交成功'), ('Request submitted','Demo submission complete'),
            ]:
                app = app.replace(src, dest)
            (folder / asset).write_text(app)
        (folder / 'assets').symlink_to(WEB / 'assets', target_is_directory=True)
        shutil.copy(HERE / 'workspace_fixture.js', folder / 'backend.js')
        (folder / 'preview-config.js').write_text("window.CARE_INTAKE_CONFIG={mode:'preview'};")
        body = (WEB / 'index.html').read_text().replace(' https://esm.sh','').replace(' https://*.supabase.co','')
        (folder / 'index.html').write_text(body)
        with ThreadingHTTPServer(('127.0.0.1', 8791), partial(Handler, directory=tmp)) as server:
            print('http://127.0.0.1:8791/?role=staff#/zh/account', flush=True)
            server.serve_forever()
