# Governo do Leão — Motor de Notificações Web Push & PWA

## Como rodar localmente
```bash
uvicorn backend.server:app --host 0.0.0.0 --port 8000
```
Acesse `http://localhost:8000` (localhost é contexto seguro para Service Worker + Web Push).

## Como implantar em produção (HTTPS obrigatório para Android)
1. Suba esta pasta para **Render**, **Railway**, **Fly.io** ou VPS com HTTPS (TLS).
2. Configure o comando de inicialização:
   `uvicorn backend.server:app --host 0.0.0.0 --port $PORT`
3. Defina as variáveis de ambiente (`VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_PEM`, `GDL_DB_PATH`).
4. No Android Chrome, abra a URL HTTPS, toque em **Configurações > Ativar Push** e instale como PWA (**Adicionar à tela inicial**).

## Limitações reais do Android / Web Push
- **App fechado / tela bloqueada:** O som e a vibração dependem do canal de notificações do Chrome no Android e do modo Não Perturbe / Silencioso do aparelho; áudio personalizado via Web Audio API só toca com o app aberto.
- **Economia de bateria (Doze Mode):** Alguns fabricantes (Xiaomi, Samsung, Motorola) atrasam notificações se a otimização de bateria estiver restrita para o Chrome/PWA.
