for (const button of document.querySelectorAll('[data-print]')) {
  button.addEventListener('click', () => window.print());
}

for (const form of document.querySelectorAll('[data-wizard]')) {
  const steps = [...form.querySelectorAll('[data-step]')];
  const actions = form.querySelector('[data-wizard-actions]');
  const back = form.querySelector('[data-back]');
  const next = form.querySelector('[data-next]');
  const submit = form.querySelector('button[type=submit]');
  const output = form.querySelector('[data-estimate]');
  const review = form.querySelector('[data-review]');
  const category = form.elements.namedItem('category');
  const condition = form.elements.namedItem('condition');
  const quantity = form.elements.namedItem('quantity');
  const point = form.elements.namedItem('point');
  const rates = JSON.parse(category.dataset.rates);
  let current = 0;

  function estimate() {
    const rate = rates[category.value]?.[condition.value];
    const amount = Number(quantity.value);
    return Number.isInteger(rate) && Number.isInteger(amount) && amount >= 1 && amount <= 30
      ? new Intl.NumberFormat('pt-BR').format(rate * amount) + ' pontos estimados'
      : 'Selecione a categoria e a quantidade para estimar os pontos.';
  }
  function show(focus = false) {
    steps.forEach((step, index) => { step.hidden = index !== current; });
    back.hidden = current === 0;
    next.hidden = current === steps.length - 1;
    submit.hidden = !next.hidden;
    if (current === 2) {
      review.textContent = [
        category.selectedOptions[0]?.textContent, condition.value, quantity.value + ' peça(s)',
        point.selectedOptions[0]?.textContent, estimate()
      ].filter(Boolean).join(' · ');
    }
    if (focus) {
      const target = steps[current].querySelector('input,select');
      if (target) target.focus();
      else {
        steps[current].tabIndex = -1;
        steps[current].focus();
      }
    }
  }
  function advance() {
    const invalid = [...steps[current].querySelectorAll('input,select')].find(field => !field.checkValidity());
    if (invalid) return invalid.reportValidity();
    if (current < steps.length - 1) current++;
    show(true);
  }
  back.addEventListener('click', () => { if (current > 0) current--; show(true); });
  next.addEventListener('click', advance);
  form.addEventListener('input', () => { output.textContent = estimate(); });
  form.addEventListener('submit', event => {
    if (current === steps.length - 1) return;
    event.preventDefault();
    advance();
  });
  form.addEventListener('invalid', event => {
    const index = steps.findIndex(step => step.contains(event.target));
    if (index >= 0 && index !== current) { current = index; show(true); }
  }, true);
  actions.hidden = false;
  output.textContent = estimate();
  show();
}

