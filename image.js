/* 블로그용 달력 이미지. 한 달 일정을 엑셀 달력 모양의 PNG로 그린다. 투자기록은 넣지 않는다. */
const Picture = (() => {
  const L = Logic, W = 1057, X = 11, CW = 206, ROW = 23, FONT = '"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const BG = { sub: '#c4e6cc', spac: '#b4dce2', off: '#808080', refund: '#d9d9d9', list: '#f5c5b1', put: '#fbc0df', rights: '#a9c1ff', fresh: '#fce4d8' }, PRICE = { up: '#e00000', down: '#0a1fe0', mid: '#076127' }, TAG = { type: '#5b1fa8', put: '#b0186e' };
  const won = n => Math.round(n).toLocaleString('ko-KR'), INK = '#111';
  /* 달력 화면(https://pickmom.github.io/ipo/#calendar)을 여는 QR. 한 줄이 16진수 하나, 29x29칸(오류 보정 M). 주소를 바꾸면 새로 만들어야 한다. */
  const QR = '1fcf1e7f 10406841 175a165d 175bc85d 175e1f5d 10553541 1fd5557f 107100 17c0e97c 11b5ff1 6c3a860 319300a 9510e0c 14269ff1 1075f86c 98ea152 1af8690c 162d1ff5 12543574 13af4002 146f2bf7 1bd11f 1fc6f75c 10568711 175e69f4 17500f8f 175f3afe 1049515a 1fd74edc'.split(' ').map(h => parseInt(h, 16)), QS = QR.length * 4, QT = '찍으면 최신 일정';
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

  async function draw(month, ipos, isHol, credit, source, extra = []) {
    /* extra: 상장사의 실권주·일반공모. 종목 수와 증권사 집계에는 넣지 않는다. */
    const stocks = [...ipos, ...extra], sum = L.summary(month, ipos), [y, m] = month.split('-').map(Number);
    const tally = l => l.map(([b, n]) => b + (n > 1 ? n : '')).join(', ');
    const words = credit + source + QT + '공모주 메이커 by 자산메이커 픽맘' + stocks.map(s => L.label(s) + L.tags(s).join('')).join('') + '환매청상실권일반신주변경가능예정/년월화수목금요일공모주업데이트일반청약종목스팩증권사상환철회차<>*/:,()-.~0123456789';
    await Promise.all([600, 700].map(w => document.fonts.load(`${w} 16px "IBM Plex Sans KR"`, words).catch(() => {})));
    const logo = await load('logo.png');
    const c = document.createElement('canvas'), g = c.getContext('2d');
    const font = (px, w = 700) => { g.font = `${w} ${px}px ${FONT}`; };
    /* 칸보다 긴 글자는 조금 줄이고, 그래도 길면 말줄임한다. */
    const fit = (t, max, px) => { font(px); while (g.measureText(t).width > max && px > 11) font(--px); if (g.measureText(t).width > max) { while (t && g.measureText(t + '…').width > max) t = t.slice(0, -1); t += '…'; } return t; };
    const wrap = (t, max) => { const out = ['']; for (const p of t.split(/(?<=, )/)) { const i = out.length - 1; if (out[i] && g.measureText(out[i] + p.trimEnd()).width > max) out.push(p); else out[i] += p; } return out; };

    /* 청약 줄에 붙는 표시(기술A/BBB, 환매3개월 등). 이름 뒤에 다 들어가지 않으면 다음 줄에 적는다. */
    const tagOf = e => { const t = e.kind === 'sub' && e.nth === 1 ? L.tags(e.s).join('·') : ''; return t && `*${t}*`; };
    /* 상장 유형과 환매청구권은 색을 달리해 이어 쓴다. */
    const drawTag = (t, x, y) => { for (const p of t.split(/(?=환매)/)) { text(p, x, y, p.startsWith('환매') ? TAG.put : TAG.type); x += g.measureText(p).width; } };
    const weeks = L.layout(month, stocks, isHol, { tall: e => { const t = tagOf(e); font(14.5); return !!t && g.measureText('청/' + L.label(e.s) + t).width > e.span * CW - 8; } });

    /* 증권사 상자: 마지막 주 오른쪽 세 칸이 비어 있으면 그 안에, 아니면 달력 아래에 둔다. */
    font(17);
    const boxW = CW * 2.5, lines = sum.brokers.length + sum.spacBrokers.length ? [...(sum.brokers.length ? wrap(tally(sum.brokers), boxW - 30) : []), ...(sum.spacBrokers.length ? wrap('스팩 : ' + tally(sum.spacBrokers), boxW - 30) : [])] : [];
    const boxH = lines.length ? 46 + lines.length * 27 : 0, last = weeks.at(-1), inside = !last.ev.some(e => e.col + e.span > 2);
    /* QR: 달력 아래 왼쪽, 증권사 상자 옆. 상자가 달력 안에 있으면 마지막 주의 빈 월·화 칸에 넣고, 빈 칸이 없으면 역시 달력 아래에 둔다. */
    const qrCol = boxH && inside ? [0, 1].findIndex(c => !last.ev.some(e => e.col <= c && e.col + e.span > c)) : -1;
    const hs = weeks.map((w, i) => Math.max(24 + (w.rows + 1) * ROW, 98, w === last && inside && boxH ? boxH + 44 : 0, w === last && qrCol >= 0 ? QS + 66 : 0));
    const top = 117, H = top + hs.reduce((a, b) => a + b, 0) + (qrCol >= 0 ? 12 : Math.max(inside ? 0 : boxH, QS + 4) + 24) + 30;
    const k = 2; c.width = W * k; c.height = H * k; g.scale(k, k); g.textBaseline = 'middle';
    const text = (t, x, y, col = INK, al = 'left') => { g.fillStyle = col; g.textAlign = al; g.fillText(t, x, y); };
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const R = X + CW * 5;

    rect(0, 0, W, H, '#fff');
    font(18); text(credit, 15, 16, '#555');
    rect(X, 29, CW * 5, 35, '#fbf2d7'); font(26); text(`${y}년 ${m}월 공모주`, X + CW * 2.5, 47, INK, 'center');
    font(16); if (sum.updated) text(`${+sum.updated.slice(5, 7)}/${+sum.updated.slice(8)} 업데이트`, X + CW * 4.5, 47, INK, 'center');
    [['일반', sum.gen, BG.sub], ['스팩', sum.spac, BG.spac]].forEach(([t, n, col], i) => { const x = X + CW * (3 + i); rect(x, 63, CW, 23, col); g.strokeStyle = '#111'; g.lineWidth = 2; g.strokeRect(x, 63, CW, 23); font(14); text(`${t}공모청약 ${n}종목`, x + CW / 2, 75, INK, 'center'); });
    font(16); ['월', '화', '수', '목', '금'].forEach((d, i) => text(d + '요일', X + CW * (i + .5), 102, INK, 'center'));

    /* 워터마크: 달력 전체에 대각선으로 한 줄. 일정 막대보다 먼저 그려서 글자를 가리지 않는다. */
    const gridH = hs.reduce((a, b) => a + b, 0);
    const wm = Math.min(CW * 5, gridH * 1000 / 680);
    g.save(); g.translate(X + CW * 2.5, top + gridH / 2); g.rotate(-32 * Math.PI / 180); font(wm * .04); text('공모주 메이커 by 자산메이커 픽맘', 0, 0, 'rgba(120,95,70,.1)', 'center'); g.restore();
    /* 로고 칸. 증권사 상자가 놓일 자리는 피한다. */
    const spot = L.logoSpot(weeks, (w, c) => !(boxH && inside && w === weeks.length - 1 && c > 1) && !(w === weeks.length - 1 && c === qrCol));
    let yy = top;
    weeks.forEach((w, wi) => {
      /* 막대, 칸 선, 글자 순서로 그려서 두 칸에 걸친 글자를 선이 가르지 않게 한다. */
      for (const e of w.ev) rect(X + e.col * CW, yy + 24 + e.row * ROW, e.span * CW, ROW * (e.tall ? 2 : 1), BG[e.s.more && e.kind === 'list' ? 'fresh' : e.kind]);
      g.strokeStyle = '#bfbfbf'; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i <= 5; i++) { g.moveTo(X + i * CW + .5, yy); g.lineTo(X + i * CW + .5, yy + hs[wi]); }
      g.moveTo(X, yy + hs[wi] + .5); g.lineTo(R, yy + hs[wi] + .5); g.stroke();
      for (const e of w.ev) {
        const x = X + e.col * CW, y0 = yy + 24 + e.row * ROW, s = e.s, room = e.span * CW - 8;
        const tag = tagOf(e), tall = e.tall ? ROW : 0;
        const t = { sub: '청/', spac: '청/', off: !s.more ? '청/' : s.more === 'pub' ? '일반/' : '실권/', refund: '환/', list: s.more ? '신주/' : '상/', put: '환매/', rights: s.more === 'pub' ? '일반/' : '실권/' }[e.kind] + L.label(s) + (e.nth > 1 ? ` ${e.nth}일차` : '') + (e.kind === 'off' ? ' *철회*' : '') + (e.kind === 'rights' && s.hold && e.nth === 1 ? ' *변경 가능*' : '');
        const p = (e.kind === 'list' || e.kind === 'put') && s.price && (!s.more || s.fixed) ? ' ' + won(s.price) : e.kind === 'rights' && e.nth === 1 && s.price && (s.fixed || s.subEnd >= L.today()) ? ` ${won(s.price)}${s.fixed ? '' : ' 예정'}` : '';
        font(14.5); const pw = p ? g.measureText(p).width : 0, name = fit(t, room - pw, 14.5);
        text(name, x + 4, y0 + ROW / 2 + 1, e.kind === 'off' ? '#fff' : INK);
        if (tall) drawTag(fit(tag, room, 14.5), x + 4, y0 + ROW * 1.5); else if (tag) drawTag(tag, x + 4 + g.measureText(name).width, y0 + ROW / 2 + 1);
        if (p) { const nw = g.measureText(name).width; font(14.5); text(p, x + 4 + nw, y0 + ROW / 2 + 1, PRICE[L.priceClass(s)] || '#111'); }
        if (e.band) { font(14.5); text(`${won(s.low)}-${won(s.high)}`, x + CW - 4, y0 + tall + ROW * 1.5 + 1, INK, 'right'); }
      }
      w.days.forEach((d, i) => { if (d) { font(15); text(d.slice(8), X + CW * (i + 1) - 23, yy + 13, isHol(d) ? '#e00000' : INK, 'right'); } });
      if (spot?.week === wi && logo) { const lw = 165, lh = lw * logo.height / logo.width, dy = spot.dated ? 22 : 0; rect(X + spot.col * CW + 1, yy + dy, spot.span * CW - 1, hs[wi] - dy, '#fff'); if (dy) rect(X + spot.col * CW + 1, yy, CW - 51, dy, '#fff'); g.drawImage(logo, X + spot.col * CW + (spot.span * CW - lw) / 2, yy + dy + (hs[wi] - dy - lh) / 2, lw, lh); }
      yy += hs[wi];
    });
    rect(X, top - 2, CW * 5, 2, '#111');
    if (boxH) {
      const bx = R - boxW - 10, by = inside ? yy - boxH - 10 : yy + 12;
      rect(bx, by, boxW, boxH, '#fff'); g.strokeStyle = '#e66f3f'; g.lineWidth = 3; g.strokeRect(bx, by, boxW, boxH);
      font(16, 600); text('<증권사>', bx + 13, by + 22); font(17); lines.forEach((t, i) => text(t.trimEnd(), bx + 13, by + 49 + i * 27));
    }
    const qx = qrCol < 0 ? X + 8 : X + qrCol * CW + 20, qy = qrCol < 0 ? yy + 16 : yy - QS - 36;
    QR.forEach((row, i) => { for (let j = 0; j < QR.length; j++) if (row >> (QR.length - 1 - j) & 1) rect(qx + j * 4, qy + i * 4, 4, 4, '#000'); });
    if (qrCol < 0) { font(22); text(QT, qx + QS + 18, qy + QS / 2); } else { font(18); text(QT, qx - 6, qy + QS + 20); }
    font(16); text(source, 15, H - 19, '#555');
    return c;
  }
  return { draw };
})();
