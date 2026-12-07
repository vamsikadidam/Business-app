(function (root) {
  "use strict";
  const MAX = 999999.99;
  const money = (value) => Math.round(Number(value || 0) * 100);
  const plateLine = (catering) => ({
    quantity: catering.guests,
    rate: catering.rate,
    total: Number(catering.guests || 0) * money(catering.rate)
  });
  const rentalLine = (rental) => ({
    ...rental,
    total: Number(rental.quantity || 0) * money(rental.rate)
  });

  function calculate(event) {
    const rentals = event.rentals.map(rentalLine);
    const catering = plateLine(event.catering);
    const transport = money(event.transport);
    const subtotal = rentals.reduce((sum, row) => sum + row.total, catering.total + transport);
    const discount = money(event.discount);
    const advance = money(event.advance);
    const total = subtotal - discount;
    const finalPayment = money(event.finalPayment);
    const received = advance + finalPayment;
    const balance = total - received;
    const paidInFull = received > 0 && balance === 0;
    const expenses = event.expenses.reduce((sum, row) => sum + money(row.amount), 0);
    return { rentals, catering, transport, subtotal, discount, total, advance, finalPayment, received, balance,
      paidInFull, expenses, profit: total - expenses };
  }

  function validNumber(value, integer = false) {
    if (value === "") return true;
    const pattern = integer ? /^\d+$/ : /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;
    return pattern.test(String(value)) && Number(value) <= (integer ? 999999 : MAX);
  }

  function billError(event, totals) {
    if (!event.customer.trim()) return "customerRequired";
    if (totals.rentals.some((row) => !row.name.trim() || Number(row.quantity) < 1 || row.rate === "")) return "rentalRequired";
    if ((event.catering.guests !== "" || event.catering.rate !== "") &&
        (Number(event.catering.guests) < 1 || event.catering.rate === "")) return "cateringRequired";
    if (!totals.rentals.length && !totals.catering.quantity && !totals.transport) return "serviceRequired";
    if (totals.total < 0) return "discountError";
    if (totals.advance > totals.total) return "advanceError";
    if (totals.balance < 0) return "paymentError";
    if (event.showExpenses === true &&
        event.expenses.some((row) => !row.name.trim() || row.amount === "")) return "expenseRequired";
    return "";
  }

  function customerBill(event, totals) {
    return {
      customer: event.customer.trim(),
      date: event.date,
      eventType: event.eventType,
      rentals: totals.rentals,
      catering: totals.catering,
      transport: totals.transport,
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      advance: totals.advance,
      finalPayment: totals.finalPayment,
      received: totals.received,
      paidInFull: totals.paidInFull,
      balance: totals.balance,
      disclosedExpenses: event.showExpenses === true ? event.expenses.map((row) => ({
        name: row.name.trim(), amount: money(row.amount)
      })) : []
    };
  }

  function cateringEstimate(event) {
    const guests = Number(event.catering.guests);
    const expenses = event.expenses.map(({name, amount}) => ({name: name.trim(), amount: money(amount)}));
    const actual = expenses.reduce((sum, row) => sum + row.amount, 0);
    const cost = event.estimateCost ? money(event.estimateCost) : actual;
    const markup = Number(event.estimateMarkup || 0);
    const target = Math.ceil(cost * (10000 + Math.round(markup * 100)) / 10000);
    const rate = guests > 0 ? Math.ceil(target / guests / 100) * 100 : 0;
    const valid = guests > 0 && cost > 0 && expenses.length > 0 &&
      event.expenses.every((row) => row.name.trim() && row.amount !== "") &&
      validNumber(String(rate / 100));
    return { guests, expenses, actual, cost, markup, target, rate, valid };
  }

  function orderEvents(events, query) {
    const name = query.trim().normalize().toLowerCase();
    return events.map((record, index) => ({record, index}))
      .filter(({record}) => record.customer.normalize().toLowerCase().includes(name))
      .sort((a, b) => {
        const first = a.record.date || "";
        const second = b.record.date || "";
        if (!first || !second) return Number(!first) - Number(!second);
        return second.localeCompare(first);
      });
  }

  const api = { calculate, validNumber, billError, customerBill, cateringEstimate, orderEvents, money, MAX };
  if (typeof module === "object") module.exports = api;
  else root.Billing = api;
})(globalThis);
