# 🎬 Instalar google-flow-mcp (videos con Veo desde tu máquina)

> Conector que deja al agente (Claude Code **local**, Codex o Antigravity) generar videos/imágenes en **Google Flow** (Veo 3.1, Omni Flash, Nano Banana) usando **tu navegador logueado** y los **créditos de tu suscripción Flow**. No usa API key.

## ⚠️ Antes de empezar (léelo)
- **No funciona desde la sesión en la nube** (Claude web). Necesita correr **en tu VPS o PC**, con Claude Code instalado ahí.
- Usa **tu cuenta Google logueada** en el Chrome de esa máquina y **gasta créditos de tu suscripción Flow** (es de pago, rompe la regla S/0 — tú decides).
- Es **alpha** y maneja tu sesión de Google: por nuestra regla, **pásalo primero por SkillSpector** y lee sus hooks a mano.
  ```powershell
  pip install git+https://github.com/NVIDIA/SkillSpector
  git clone https://github.com/miyakejima/google-flow-mcp.git flow-rev
  skillspector scan flow-rev --no-llm
  ```

## ✅ Requisitos
- Node.js 20+ y Git.
- Chrome/Chromium **normal** (NO el de Playwright) con tu cuenta Google **ya logueada** y con **acceso a Flow**.
- Suscripción a Google Flow activa.

## 1) Clonar en carpeta estable (Windows PowerShell)
```powershell
git clone https://github.com/miyakejima/google-flow-mcp.git "$env:LOCALAPPDATA\google-flow-mcp"
cd "$env:LOCALAPPDATA\google-flow-mcp"
```

## 2) Instalar, verificar y compilar
```powershell
npm ci
npm run check
npm run build   # genera dist\index.js
```
> No instales el Chromium de Playwright. No edites el código del repo.

## 3) Conectarlo a Claude Code
Opción rápida (CLI), usando la ruta ABSOLUTA de `dist\index.js`:
```powershell
claude mcp add google-flow --scope user -- node "$env:LOCALAPPDATA\google-flow-mcp\dist\index.js"
```
O a mano, en el `.mcp.json` del proyecto:
```json
{
  "mcpServers": {
    "google-flow": {
      "command": "node",
      "args": ["C:\\Users\\TU_USUARIO\\AppData\\Local\\google-flow-mcp\\dist\\index.js"]
    }
  }
}
```
Reinicia Claude Code y confirma que aparece `google-flow` sin error (debe exponer `flow_help` y `flow_list_accounts`).

## 4) Cargar la extensión «Flow Login Bridge» (una vez)
En el Chrome donde tienes tu cuenta Google:
1. Abre `chrome://extensions/`
2. Activa **Modo de desarrollador**
3. **Cargar descomprimida** → elige la carpeta `extension` que imprimió el instalador (ej. `...\google-flow-mcp\extension`)
4. Fija (pin) la extensión **Flow Login Bridge**.

## 5) Conectar tu cuenta (le dices al agente)
> «Conecta mi cuenta de Google Flow.»

Flujo (el agente te va guiando):
1. Llama `flow_begin_account_connection` y te dice que abras **Flow Login Bridge** y toques **Connect Flow**.
2. La extensión dice **Session sent** → respondes **connected**.
3. Llama `flow_complete_account_connection`; se abre el selector de Google → eliges tu cuenta.
4. `flow_list_accounts` debe marcarla como `connected` y `defaultAccountId`.

## 6) Probar
> «¿Qué puedo hacer con Flow MCP?» → llama `flow_help`.
> «Crea un video 9:16 con Omni Flash sobre una profesora feliz usando una app, y guárdalo.»

## 🔗 Cómo lo usaremos juntos
1. Tú corres Claude Code en el VPS/PC con este MCP conectado.
2. Yo (ahí) genero los **clips reales con Veo** (9:16, por escena), espero el render y los descargo.
3. Luego los **edito y monto** igual que hoy: música ProfeTok con ducking, voz, subtítulos, efectos y cierre con Libretín.

## 🔒 Seguridad
- Maneja tu navegador con tu sesión de Google: solo instálalo en una máquina tuya de confianza.
- No le des control a páginas que no sean Flow. Si pide aprobaciones raras, detente.
- Herramientas clave: `flow_inspect_account`, `flow_help`, `flow_begin/complete_account_connection`, `flow_job_status`, `flow_download_job`.

Repo: https://github.com/miyakejima/google-flow-mcp · Licencia MIT · Estado: alpha.
