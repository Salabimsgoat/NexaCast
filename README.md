# NexaCast

Transmita sua tela por um link, direto do seu PC — otimizado para GPUs antigas
como a **Intel HD 3000** e para GPUs novas. Sem conta, sem instalar nada.

**Usar agora:** https://salabimsgoat.github.io/NexaCast/

## Como funciona

1. Quem transmite abre o site, clica em **Criar sala e transmitir** e gera o link.
2. Manda o link pra quem vai assistir (o link é a chave da sala).
3. Clica em **Compartilhar tela** e escolhe a tela/janela/aba.
4. Quem assiste abre o link e clica em **Assistir agora**. Se o host ainda não
   entrou ao vivo, fica na espera e a tela aparece sozinha.

Parar a transmissão encerra o vídeo; fechar a aba do host mata a sala e o link.

## Por que roda liso em GPU antiga

- **Detecção de GPU** pelo navegador e preset recomendado automático
  (HD 3000 → **Liso**: 854×480 · 30 fps · 1,6 Mbps por espectador).
- **H.264 na frente** na negociação, para usar o encode por hardware das Intel
  quando o navegador oferece; VP8 é o próximo da fila, VP9/AV1 ficam por último.
- **Teto por espectador** de bitrate/FPS/escala no encoder, com prioridade alta —
  quadro atrasado é descartado, não enfileirado (sem delay crescendo).
- **Adaptação automática**: se as estatísticas do WebRTC mostrarem limite de
  CPU/GPU ou de internet por alguns segundos, desce um degrau (escala/bitrate)
  sem renegociar; quando folga, sobe de volta.
- **Modo Jogo** prioriza FPS (`maintain-framerate`); **modo Texto** prioriza
  nitidez (`maintain-resolution`).
- Quem assiste pode pedir qualidade menor só pra si (Média/Baixa).

Presets: Eco 360p30 · Liso 480p30 · Equilibrado 720p30 · Jogo 60 720p60 ·
Full HD 1080p30 · Full HD 60 1080p60.

## Arquitetura (honesta)

- Site 100% estático hospedado no **GitHub Pages** — não há backend próprio.
- O vídeo vai **direto do PC do host para cada espectador** via WebRTC (P2P).
  Cada espectador usa o upload do host e um encode: numa HD 3000, 1–3
  espectadores é o ponto liso.
- A **sinalização** (apresentar host e espectadores) usa vários brokers
  públicos ao mesmo tempo (Trystero/MQTT, com redundância). Eles não veem o
  vídeo. Se a rede bloquear a conexão direta (NAT/CGNAT), relays **TURN**
  públicos (inclusive nas portas 80/443) podem carregar o tráfego.
- Áudio da tela depende do navegador/sistema: compartilhar uma **aba** no
  Chrome/Edge traz o áudio dela; no Linux, o portal de captura costuma não
  entregar o som do sistema — nesse caso, ligue o microfone.
- Transmitir pede PC com Chrome/Edge/Firefox recentes; assistir funciona
  também no celular.

## Rodar local

Qualquer servidor estático serve, por exemplo:

```sh
python3 -m http.server 8000
# abra http://localhost:8000
```

Captura de tela exige contexto seguro (HTTPS ou localhost).

## Licença

MIT. As bibliotecas vendorizadas (Trystero em `assets/trystero/`, MQTT.js em
`assets/mqtt.min.js`) mantêm suas licenças nos arquivos e em
`assets/TRYSTERO-LICENSE.txt`.
