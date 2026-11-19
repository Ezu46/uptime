import argparse, json
from http.server import BaseHTTPRequestHandler, HTTPServer
parser=argparse.ArgumentParser()
parser.add_argument('--port',type=int,default=8080)
parser.add_argument('--old',action='store_true')
args=parser.parse_args()
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/status':
            self.send_error(404); return
        body = ({'status':'healthy'} if self.path == '/health' else
                {'service':'old' if args.old else 'app','status':'ok'})
        data=json.dumps(body).encode()
        self.send_response(200);self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
HTTPServer.allow_reuse_address=True
print('Serving HTTP on 127.0.0.1:'+str(args.port),flush=True)
HTTPServer(('127.0.0.1',args.port),Handler).serve_forever()
