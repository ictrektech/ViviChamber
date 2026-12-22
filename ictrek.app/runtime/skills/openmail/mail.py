# Run in the existing VOS tenant. Do not put the capability in shell arguments.
import os, sys, urllib.request, urllib.error
prefix = 'ZCODE' if os.environ.get('ZCODE_VOS_CAPABILITY') else 'OPENCHAMBER'
base = prefix+'_VOS_CAPABILITY'
request = urllib.request.Request(os.environ[base+'_URL']+'/openmail', data=sys.stdin.buffer.read(24117249),
    headers={'Content-Type':'application/json','Authorization':'Bearer '+os.environ[base]})
try:
    response = urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=215)
except urllib.error.HTTPError as error:
    response = error
with response:
    sys.stdout.buffer.write(response.read())
sys.exit(response.status!=200)
