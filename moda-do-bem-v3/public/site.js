
for (const button of document.querySelectorAll('[data-print]')) button.addEventListener('click', () => window.print());

for (const button of document.querySelectorAll('[data-password-toggle]')) {
  const input=document.getElementById(button.getAttribute('aria-controls'));
  button.hidden=false;
  button.addEventListener('click',()=>{
    const showing=input.type==='password';
    input.type=showing?'text':'password';
    button.setAttribute('aria-pressed',String(showing));
    button.textContent=showing?'Ocultar':'Mostrar';
  });
}

for (const guide of document.querySelectorAll('[data-strength]')) {
  const password=guide.closest('form')?.elements.namedItem('password');
  if (!password) continue;
  guide.hidden=false;
  const meter=guide.querySelector('meter');
  const name=guide.querySelector('span');
  const update=()=>{
    const value=password.value;
    const varieties=[/[A-Z]/.test(value),/[a-z]/.test(value),/\d/.test(value),/[^a-zA-Z0-9]/.test(value)].filter(Boolean).length;
    const score=value.length<10?0:Math.min(4,1+(value.length>=14?1:0)+(value.length>=20?1:0)+(varieties>=3?1:0));
    meter.value=score;
    name.textContent=value?['Curta','Básica','Moderada','Forte','Muito forte'][score]:'';
  };
  password.addEventListener('input',update);
  update();
}

for (const countdown of document.querySelectorAll('[data-cooldown]')) {
  const button=countdown.parentElement.querySelector('button[type=submit]');
  let remaining=Number(countdown.dataset.cooldown);
  const update=()=>{
    button.disabled=remaining>0;
    countdown.textContent=remaining>0?'Você pode solicitar outro código em '+remaining+' s.':'Pode solicitar um novo código.';
  };
  update();
  if (remaining<=0) continue;
  const timer=setInterval(()=>{
    remaining--;
    update();
    if (remaining<=0) clearInterval(timer);
  },1000);
}

const otp=document.querySelector('.otp-input');
otp?.addEventListener('input',()=>{
  otp.value=otp.value.replace(/\D/g,'').slice(0,otp.maxLength);
});

for (const button of document.querySelectorAll('[data-copy]')) {
  if (!navigator.clipboard) continue;
  const feedback=button.nextElementSibling;
  button.hidden=false;
  button.addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      feedback.textContent='Copiado.';
    } catch {
      feedback.textContent='Selecione o texto para copiar.';
    }
  });
}

for (const form of document.querySelectorAll('[data-wizard]')) {
  const steps=[...form.querySelectorAll('[data-step]')];
  const stepper=document.querySelector('[data-stepper]');
  const markers=[...stepper.children];
  const actions=form.querySelector('[data-wizard-actions]');
  const back=form.querySelector('[data-back]');
  const next=form.querySelector('[data-next]');
  const submit=form.querySelector('button[type=submit]');
  const output=form.querySelector('[data-estimate]');
  const review=form.querySelector('[data-review]');
  const category=form.elements.namedItem('category');
  const condition=form.elements.namedItem('condition');
  const quantity=form.elements.namedItem('quantity');
  const point=form.elements.namedItem('point');
  const rates=JSON.parse(form.dataset.rates);
  let current=0;

  const categoryValue=()=>form.querySelector('[name=category]:checked')?.value || '';
  function estimate() {
    const rate=rates[categoryValue()]?.[condition.value];
    const amount=Number(quantity.value);
    return Number.isInteger(rate) && Number.isInteger(amount) && amount>=1 && amount<=30
      ? new Intl.NumberFormat('pt-BR').format(rate*amount)+' pontos estimados'
      : 'Selecione a categoria e a quantidade para estimar os pontos.';
  }
  function show(focus=false) {
    steps.forEach((step,index)=>{step.hidden=index!==current;});
    markers.forEach((marker,index)=>{
      if(index===current) marker.setAttribute('aria-current','step');
      else marker.removeAttribute('aria-current');
    });
    back.hidden=current===0;
    next.hidden=current===steps.length-1;
    submit.hidden=!next.hidden;
    if (current===steps.length-1) {
      const selectedCategory=form.querySelector('[name=category]:checked')?.closest('label')?.textContent.trim();
      review.textContent=[selectedCategory,condition.value,quantity.value+' peça(s)',point.selectedOptions[0]?.textContent,estimate()].filter(Boolean).join(' · ');
    }
    if (focus) {
      const target=steps[current].querySelector('input,select')||steps[current];
      if(target===steps[current]) target.tabIndex=-1;
      target.focus();
    }
  }
  function advance() {
    const invalid=[...steps[current].querySelectorAll('input,select')].find(field=>!field.checkValidity());
    if (invalid) return invalid.reportValidity();
    if (current<steps.length-1) current++;
    show(true);
  }
  for (const button of form.querySelectorAll('[data-quantity]')) {
    button.hidden=false;
    button.addEventListener('click',()=>{
      if(button.dataset.quantity==='1') quantity.stepUp();
      else quantity.stepDown();
      output.textContent=estimate();
    });
  }
  back.addEventListener('click',()=>{if(current>0)current--;show(true);});
  next.addEventListener('click',advance);
  form.addEventListener('input',()=>{output.textContent=estimate();});
  form.addEventListener('submit',event=>{
    if(current===steps.length-1)return;
    event.preventDefault();
    advance();
  });
  form.addEventListener('invalid',event=>{
    const index=steps.findIndex(step=>step.contains(event.target));
    if(index>=0&&index!==current){current=index;show(true);}
  },true);
  actions.hidden=false;
  stepper.hidden=false;
  output.textContent=estimate();
  show();

  const photo=form.elements.namedItem('photo');
  const preview=form.querySelector('[data-photo-preview]');
  const picture=preview.querySelector('img');
  let objectUrl;
  function resetPreview() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    picture.removeAttribute('src');
    preview.hidden=true;
  }
  preview.querySelector('[data-remove-photo]').addEventListener('click',()=>{
    photo.value='';
    photo.setCustomValidity('');
    resetPreview();
  });
  photo.addEventListener('change',async()=>{
    resetPreview();
    photo.setCustomValidity('');
    const file=photo.files[0];
    if (!file)return;
    const limit=1048576;
    try {
      let selected=file;
      if(file.size>limit && file.size<=16*limit && window.createImageBitmap && window.DataTransfer) {
        photo.setCustomValidity('A imagem está sendo preparada.');
        const bitmap=await createImageBitmap(file);
        try {
          if(photo.files[0]!==file)return;
          const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
          const canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(bitmap.width*scale));
          canvas.height=Math.max(1,Math.round(bitmap.height*scale));
          canvas.getContext('2d',{alpha:false}).drawImage(bitmap,0,0,canvas.width,canvas.height);
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));
          if(photo.files[0]!==file)return;
          if(blob&&blob.size<=limit) {
            const transfer=new DataTransfer();
            selected=new File([blob],'doacao.jpg',{type:'image/jpeg'});
            transfer.items.add(selected);
            photo.files=transfer.files;
          }
        } finally {bitmap.close();}
      }
      if(selected.size>limit) {
        photo.setCustomValidity('Escolha uma imagem JPEG ou PNG de até 1 MB.');
        return;
      }
      photo.setCustomValidity('');
      objectUrl=URL.createObjectURL(selected);
      picture.src=objectUrl;
      preview.hidden=false;
    } catch {
      if(photo.files[0]===file)photo.setCustomValidity('Não foi possível preparar a imagem.');
    }
  });
}

for (const form of document.querySelectorAll('[data-auth-form],[data-resend-form]')) {
  form.addEventListener('submit',event=>{
    if (event.defaultPrevented) return;
    const button=event.submitter||form.querySelector('button[type=submit]');
    if(!button)return;
    button.disabled=true;
    form.setAttribute('aria-busy','true');
    button.textContent='Aguarde…';
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted&&form.hasAttribute('aria-busy'))window.location.reload();
  });
}
