for (const form of document.querySelectorAll('[data-v4-donation]')) {
  const phases=[...form.querySelectorAll('[data-phases]')];
  const items=[...form.querySelectorAll('[data-item]')];
  const social=JSON.parse(form.dataset.rates);
  const recycling=JSON.parse(form.dataset.recycling);
  const point=form.elements.point;
  const add=form.querySelector('[data-add-item]');
  const summary=form.querySelector('[data-v4-summary]');
  const favorite=form.closest('.workspace-content')?.querySelector('form[action="/doar/favorito"]');
  let stage=0;

  const data=row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(input=>[input.name.split('_')[0],input.value]));
  const visible=()=>items.filter(row=>!row.hidden);
  function toggle(row, hide) {
    row.hidden=hide;
    row.disabled=hide;
    add.hidden=visible().length>=items.length;
  }
  function sync() {
    let total=0, points=0, forSocial=0, forRecycling=0;
    for (const item of visible().map(data)) {
      const quantity=Number(item.quantity)||0;
      total+=quantity;
      if(item.destination==='recycling') {
        forRecycling+=quantity;
        points+=quantity*(recycling[item.category]??0);
      } else {
        forSocial+=quantity;
        points+=quantity*(social[item.category]?.[item.condition]??0);
      }
    }
    const place=point.selectedOptions[0];
    const invalid=total>Number(place.dataset.limit)||forRecycling>0&&place.dataset.recycling!=='1'||
      forSocial>0&&place.dataset.social!=='1';
    point.setCustomValidity(invalid?'O ponto não aceita essa quantidade ou destinação. Confira os limites.':'');
    summary.textContent=total+' peças · '+forSocial+' para doação social · '+forRecycling+' para reciclagem · '+points+' pontos estimados · '+place.textContent;
    if (favorite) {
      favorite.elements.point.value=point.value;
      const selected=place.textContent.endsWith(' · Favorito');
      favorite.elements.active.value=selected?'0':'1';
      favorite.querySelector('button').textContent=selected?'Remover dos favoritos':'Favoritar ponto';
    }
  }
  function show(index, focus=false) {
    stage=index;
    phases.forEach((phase,i)=>{phase.hidden=i!==stage;});
    sync();
    if(focus) {
      const title=phases[stage].querySelector('h2');
      title.tabIndex=-1;
      title.focus();
    }
  }
  for(const [i,item] of items.entries()) {
    toggle(item,i>0&&!data(item).category&&!data(item).quantity);
    const category=item.querySelector('select');
    const quantity=item.querySelector('input');
    category.required=true;
    quantity.required=true;
    item.querySelector('[data-remove]')?.addEventListener('click',()=>{
      category.value='';
      quantity.value='';
      toggle(item,true);
      sync();
      add.focus();
    });
    const remove=item.querySelector('[data-remove]');
    if(remove)remove.hidden=false;
  }
  for (const button of form.querySelectorAll('[data-page-next],[data-page-back]')) {
    button.hidden=false;
    button.addEventListener('click',()=>{
      sync();
      if (button.hasAttribute('data-page-back')) return show(stage-1,true);
      const invalid=[...phases[stage].querySelectorAll('input,select')].find(input=>!input.disabled&&!input.checkValidity());
      if(invalid)return invalid.reportValidity();
      show(stage+1,true);
    });
  }
  add.addEventListener('click',()=>{
    const row=items.find(item=>item.hidden);
    if(row){toggle(row,false);row.querySelector('select').focus();}
  });
  form.addEventListener('input',sync);
  form.addEventListener('invalid',event=>{
    const index=phases.findIndex(phase=>phase.contains(event.target));
    if(index>=0&&index!==stage)show(index);
  },true);
  show(0);
}

for (const preset of document.querySelectorAll('[data-occupancy]')) {
  preset.addEventListener('change',()=>{preset.form.elements.percent.value=preset.value;});
}

for (const form of document.querySelectorAll('[data-qr-form]')) {
  const start=form.querySelector('[data-camera-start]');
  const stop=form.querySelector('[data-camera-stop]');
  const status=form.querySelector('[data-camera-status]');
  const video=form.querySelector('video');
  let stream, timer, generation=0;
  if(!navigator.mediaDevices?.getUserMedia)continue;
  start.hidden=false;
  function close() {
    generation++;
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;
    video.hidden=true;
    start.hidden=false;
    stop.hidden=true;
  }
  async function open() {
    const current=++generation;
    stop.hidden=false;
    start.hidden=true;
    status.textContent='Aguardando permissão para abrir a câmera.';
    try {
      const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(current!==generation){camera.getTracks().forEach(track=>track.stop());return;}
      stream=camera;
      video.srcObject=stream;
      video.hidden=false;
      await video.play();
      status.textContent='Aponte para o QR Code.';
      const detector=typeof BarcodeDetector==='function' &&
        (await BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new BarcodeDetector({formats:['qr_code']}) : null;
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('2d',{willReadFrequently:true});
      async function scan() {
        if(current!==generation)return;
        let code;
        if(video.readyState>=2) {
          if(detector)code=(await detector.detect(video).catch(()=>[]))[0]?.rawValue;
          if(!code&&window.jsQR&&video.videoWidth) {
            canvas.width=Math.min(video.videoWidth,540);
            canvas.height=Math.round(video.videoHeight*canvas.width/video.videoWidth);
            context.drawImage(video,0,0,canvas.width,canvas.height);
            const frame=context.getImageData(0,0,canvas.width,canvas.height);
            code=window.jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'})?.data;
          }
        }
        if(current!==generation)return;
        if(code && new RegExp('^(?:'+form.elements.code.pattern+')$').test(code)) {
          form.elements.code.value=code;
          close();
          form.requestSubmit();
        } else timer=setTimeout(scan,260);
      }
      if(!detector&&!window.jsQR)throw new Error('Leitura indisponível');
      timer=setTimeout(scan,100);
    } catch {
      if(current!==generation)return;
      close();
      status.textContent='Não foi possível ler pela câmera. Digite o código exibido.';
    }
  }
  start.addEventListener('click',open);
  stop.addEventListener('click',()=>{close();status.textContent='Câmera fechada. Você pode digitar o código.';});
  form.addEventListener('submit',close);
  window.addEventListener('pagehide',close);
}
