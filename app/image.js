function billImage(bill, translate, rupees, stationery) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const estimate = bill.internalEstimate;
  const marriage = bill.eventType === "marriage";
  const reception = bill.eventType === "reception";
  const housewarming = bill.eventType === "housewarming";
  const festive = marriage || reception || housewarming;
  const standard = !festive;
  const left = standard ? 206 : marriage ? 72 : 108;
  const right = 1024 - left;
  const bodyWidth = right - left;
  const font = (size, weight = 500) => `${weight} ${size}px system-ui, sans-serif`;
  const rows = [];
  const add = (title, amount, detail = "") => rows.push({ title, amount, detail });
  if (estimate) {
    for (const row of estimate.expenses) add(row.name, row.amount);
    add(translate("expenseTotal"), estimate.actual);
    if (estimate.cost !== estimate.actual) add(translate("estimateBase"), estimate.cost);
    add(`${translate("estimateTarget")} · ${estimate.markup}%`, estimate.target);
  } else {
    for (const row of bill.rentals) add(row.name, row.total, `${row.quantity} × ${rupees(Billing.money(row.rate))}`);
    if (bill.catering.quantity) add(translate("catering"), bill.catering.total,
      `${bill.catering.quantity} ${translate("plates")} × ${rupees(Billing.money(bill.catering.rate))}`);
    if (bill.transport) add(translate("transport"), bill.transport);
    add(translate("subtotal"), bill.subtotal);
    if (bill.discount) {
      add(translate("discount"), -bill.discount);
      add(translate("total"), bill.total);
    }
    if (bill.advance) add(translate("advance"), -bill.advance);
    if (bill.finalPayment) add(translate("finalPayment"), -bill.finalPayment);
    if (bill.paidInFull) add(translate("received"), bill.received);
  }
  const expenseRows = (bill.disclosedExpenses || []).map(({ name, amount }) => ({ title: name, amount }));

  const segment = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  function wrap(value, width, face) {
    ctx.font = face;
    const lines = [];
    let line = "";
    for (const word of value.trim().split(/\s+/u)) {
      const joined = line ? `${line} ${word}` : word;
      if (ctx.measureText(joined).width <= width) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const { segment: part } of segment.segment(word)) {
        if (line && ctx.measureText(line + part).width > width) {
          lines.push(line);
          line = "";
        }
        line += part;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  const identity = wrap("SVS & KK Catering", 850, font(49, 750));
  const customer = wrap(bill.customer, bodyWidth - 10, font(38, 720));
  for (const row of [...rows, ...expenseRows]) {
    row.lines = wrap(row.title, standard ? 330 : marriage ? 495 : 420, font(32, 650));
    row.height = 27 + row.lines.length * 44 + (row.detail ? 37 : 0);
  }
  const headingOffset = reception ? 134 : housewarming ? 44 : 0;
  const header = 269 + identity.length * 62 + headingOffset;
  const start = header + (customer.length ? 105 + customer.length * 50 : 52) +
    (bill.date ? 47 : 0) + (estimate ? 46 : 0);
  const heightOf = (list) => list.reduce((sum, row) => sum + row.height, 0);
  const expenseHeight = expenseRows.length ? 144 + heightOf(expenseRows) : 0;
  canvas.width = 1024;
  const contentEnd = start + heightOf(rows) + expenseHeight;
  canvas.height = contentEnd + (housewarming ? 700 : marriage ? 620 : reception ? 660 : 440);
  const green = standard || housewarming ? "#3d5631" : reception ? "#263e4d" : "#65213e";
  const muted = festive ? "#765365" : "#486359";
  const gold = festive ? "#f5d891" : "#e7c980";
  function print(value, x, y, size, color = green, weight = 500, align = "left", maxWidth) {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
  }
  const width = stationery.naturalWidth;
  const height = stationery.naturalHeight;
  const top = Math.round(height * 0.33);
  const bottom = Math.round(height * (marriage ? 0.40 : housewarming ? 0.36 : reception ? 0.29 : 0.13));
  const footer = marriage || housewarming ? 400 : reception ? 350 : 150;
  const cap = reception || housewarming ? 360 : 465;
  ctx.drawImage(stationery, 0, 0, width, top, 0, 0, canvas.width, cap);
  ctx.drawImage(stationery, 0, top, width, height - top - bottom,
    0, cap, canvas.width, canvas.height - cap - footer);
  ctx.drawImage(stationery, 0, height - bottom, width, bottom,
    0, canvas.height - footer, canvas.width, footer);
  if (marriage) {
    ctx.fillStyle = "rgba(255, 248, 229, 0.96)";
    ctx.beginPath();
    ctx.roundRect(52, header + 14, 920, contentEnd + 264 - header, 22);
    ctx.fill();
  }
  identity.forEach((line, index) =>
    print(line, 512, 158 + headingOffset + index * 62, 49, green, 750, "center", 550));
  print("Kadidam Koteswara Rao", 512, header - 139, 32, green, 650, "center");
  print("+91 9948131313  ·  +91 9440364233", 512, header - 96, 28, green, 500, "center");
  const title = translate(estimate ? "estimate" : bill.paidInFull ? "paymentReceipt" : festive ? `${bill.eventType}Bill` : "billing");
  print(title, 512, header - 39, 34, green, 650, "center");
  if (customer.length) print(translate("customer"), left, header + 56, 26, muted);
  customer.forEach((line, index) => print(line, left, header + 104 + index * 50, 38, green, 720));
  if (bill.date) print(`${translate("date")} · ${bill.date.split("-").reverse().join("/")}`,
    left, header + 108 + customer.length * 50, 27, muted);
  if (estimate) print(`${translate("guests")} · ${estimate.guests}`, left, start - 38, 27, muted);

  let y = start;
  function drawRow(row) {
    ctx.fillStyle = festive ? "#dfc9ab" : "#dce1d6";
    ctx.fillRect(left, y, bodyWidth, 2);
    row.lines.forEach((line, index) => print(line, left, y + 47 + index * 44, 32, green, 650));
    print(rupees(row.amount), right, y + 47, 32, green, 720, "right", standard ? 255 : 360);
    if (row.detail) print(row.detail, left, y + 40 + row.lines.length * 44, 25, muted, 500, "left", bodyWidth);
    y += row.height;
  }
  rows.forEach(drawRow);
  ctx.fillStyle = green;
  ctx.fillRect(left, y + 18, bodyWidth, 96);
  const resultLabel = estimate ? "estimateRate" : bill.paidInFull ? "paidInFull" : "balance";
  print(translate(resultLabel), left + 26, y + 80, 32, "#fff", 750, "left", standard ? 300 : 420);
  print(rupees(estimate ? estimate.rate : bill.balance), right - 28, y + 80, 41, gold, 750, "right", standard ? 240 : 330);
  if (expenseRows.length) {
    y += 152;
    print(translate("expenseBreakdown"), left, y + 30, 32, green, 750, "left", bodyWidth - 230);
    print(translate("amount"), right, y + 30, 28, muted, 650, "right", 220);
    y += 50;
    expenseRows.forEach(drawRow);
    y -= 58;
  }
  if (estimate) {
    print(translate("estimatePrivate"), 512, y + 188, 34, green, 750, "center", bodyWidth - 20);
  } else {
    print(translate("thankYou"), 512, y + 188, 49, green, 750, "center");
    const message = bill.paidInFull ? "paymentThanks" : festive ? "weddingThanks" : "closing";
    print(translate(message), 512, y + 242, 27, muted, 550, "center", bodyWidth - 20);
  }
  return canvas.toDataURL("image/png");
}
