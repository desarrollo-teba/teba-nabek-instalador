"""Prueba real aislada: requiere gh autenticado; nunca muestra la clave."""
import os, pathlib, subprocess, tempfile, json, shutil
REPO = pathlib.Path(__file__).resolve().parents[1]
SCRATCH = pathlib.Path('C:/Users/Teba/AppData/Local/hermes/cache/scratch')
raiz = pathlib.Path(tempfile.mkdtemp(prefix='teba-cmd-', dir=SCRATCH))
env = os.environ.copy()
env.update(USERPROFILE=str(raiz/'perfil'), LOCALAPPDATA=str(raiz/'local'), HOME=str(raiz/'perfil'), TEMP=str(raiz/'temp'), TMP=str(raiz/'temp'), TEBA_KB_DRY_SYSTEM='1', TEBA_KB_NO_PAUSA='1')
for p in ['perfil/.claude/skills', 'perfil/.codex/skills', 'temp', 'salida']:
    (raiz/p).mkdir(parents=True)
base = raiz/'local/TEBA-NABEK'
def ps(*args):
    p = subprocess.run(['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', *map(str,args)], env=env, cwd=REPO, capture_output=True)
    assert p.returncode == 0, p.stdout.decode(errors='replace')+p.stderr.decode(errors='replace')
    return p.stdout.decode(errors='replace')
try:
    assert (REPO/'crear-instalador.ps1').exists(), 'Falta el generador PowerShell'
    token = env.pop('TEBA_KB_TOKEN', None) or subprocess.check_output(['gh.exe','auth','token'], text=True).strip()
    env['TEBA_KB_TOKEN'] = token
    ps('-File', REPO/'crear-instalador.ps1', '-ClaveDesdeEntorno', '-CarpetaSalida', raiz/'salida')
    env.pop('TEBA_KB_TOKEN')
    cmd = raiz/'salida/Instalar TEBA-NABEK.cmd'
    original = cmd.read_bytes()
    env['TEBA_KB_TOKEN'] = 'clave-de-prueba-invalida'
    invalida = subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(REPO/'crear-instalador.ps1'),'-ClaveDesdeEntorno','-CarpetaSalida',str(raiz/'salida')], env=env, capture_output=True)
    env.pop('TEBA_KB_TOKEN')
    assert invalida.returncode != 0 and cmd.read_bytes() == original
    def ejecutar_cmd(p):
        r = subprocess.run(['cmd.exe','/d','/c',str(p)], env=env, capture_output=True)
        assert r.returncode == 0, r.stdout.decode(errors='replace')+r.stderr.decode(errors='replace')
        return r.stdout.decode(errors='replace')
    print(ejecutar_cmd(cmd).strip())
    enlaces = json.loads((base/'enlaces.json').read_text(encoding='utf-8-sig'))
    assert len(enlaces) >= 45, f'Solo {len(enlaces)} enlaces'
    grupos = {}
    for e in enlaces:
        grupo = str(pathlib.Path(e['ruta']).parent)
        grupos[grupo] = grupos.get(grupo, 0) + 1
    assert len(grupos) == 3 and min(grupos.values()) >= 15
    sha = json.loads((base/'estado.json').read_text(encoding='utf-8-sig'))['sha']
    print('SHA privado comprobado:', sha)
    for e in enlaces:
        assert (pathlib.Path(e['ruta'])/'SKILL.md').is_file()
    assert (base/'actual').is_dir()
    assert 'ya est' in ejecutar_cmd(cmd)
    # Simula una tarea propia con horarios obsoletos: la siguiente ejecucion los repara.
    sistema = json.loads((base/'sistema-simulado.json').read_text(encoding='utf-8-sig'))
    sistema['tarea']['horarios'] = ['00:00']
    (base/'sistema-simulado.json').write_text(json.dumps(sistema), encoding='utf-8')
    # Conserva activa + una anterior; elimina solo versiones propias hexadecimales.
    for numero in ('000000000001', '000000000002', '000000000003'):
        (base/'versiones'/numero).mkdir()
    # La actualizacion automatica descifra DPAPI sin token de entorno ni archivo de entrega.
    ps('-File', base/'app/actualizar.ps1', '-SimularSistema', '-Silencioso')
    assert len(list((base/'versiones').iterdir())) == 2
    assert (base/'actual/skills').is_dir()
    sistema = json.loads((base/'sistema-simulado.json').read_text(encoding='utf-8-sig'))
    assert sistema['tarea']['horarios'] == ['inicio de sesion','08:30','13:30']
    assert sistema['actualizaciones'] >= 3
    # Una carpeta real ajena nunca se sustituye ni se borra al desinstalar.
    ajeno = pathlib.Path(enlaces[0]['ruta'])
    os.rmdir(ajeno)
    ajeno.mkdir()
    (ajeno/'propio.txt').write_text('conservar', encoding='utf-8')
    assert 'Se conserva contenido ajeno' in ejecutar_cmd(cmd)
    # Búsqueda literal con grep -rlF; patrón por stdin, nunca argumento/archivo.
    scan = subprocess.run(['C:/Program Files/Git/usr/bin/grep.exe','-rlF','-f','-', str(raiz), str(REPO)], input=token.encode()+b'\n', capture_output=True, env=env)
    assert scan.returncode == 1, 'Se encontro la clave en claro (se omiten rutas por seguridad)'
    print(f'OK: {len(enlaces)} skills enlazadas; segunda ejecucion; tarea reparada; sin clave en claro.')
    print(ejecutar_cmd(base/'Desinstalar TEBA-NABEK.cmd').strip())
    assert not base.exists(), 'La base no se elimino'
    for e in enlaces:
        if pathlib.Path(e['ruta']) != ajeno:
            assert not pathlib.Path(e['ruta']).exists()
    assert (ajeno/'propio.txt').read_text(encoding='utf-8') == 'conservar'
    scan = subprocess.run(['C:/Program Files/Git/usr/bin/grep.exe','-rlF','-f','-', str(raiz), str(REPO)], input=token.encode()+b'\n', capture_output=True, env=env)
    assert scan.returncode == 1, 'Se encontro la clave tras desinstalar'
    print('OK: desinstalacion limpia, carpeta ajena conservada y sin clave en claro.')
finally:
    for p in raiz.rglob('*.cmd'):
        p.unlink()
    # El resto queda para diagnostico solo si fallo; DPAPI no revela la clave.
    print('Perfil de prueba:', raiz)
