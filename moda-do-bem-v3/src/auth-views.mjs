
import { h, link, form, check } from './views.mjs';
import { maskEmail } from './auth-flow.mjs';

function input(label, name, type, attrs, value, error) {
  const invalid = error === name ? ' aria-invalid="true" autofocus' : '';
  return '<label class="auth-field" for="auth-'+name+'"><span>'+h(label)+'</span><input id="auth-'+name+'" name="'+name+'" type="'+type+
    '" value="'+h(value)+'" '+attrs+invalid+' required></label>';
}

function password(label, name, modern, error) {
  const options = modern?'autocomplete="new-password" minlength="10" maxlength="128"':'autocomplete="current-password" maxlength="128"';
  return '<div class="password-control">'+input(label,name,'password',options,'',error)+
    '<button type="button" class="text-button password-toggle" aria-controls="auth-'+name+'" aria-pressed="false" data-password-toggle hidden>Mostrar</button></div>';
}

function shell(title, description, content) {
  return '<div class="container auth-shell"><div class="auth-art"><img src="/static/roupas.jpg" alt="" width="1200" height="800">'+
    '<div class="auth-art-copy"><p>Peças que ganham novos caminhos</p><strong>A solidariedade começa no seu armário.</strong></div></div>'+
    '<section class="auth-panel"><a class="auth-logo" href="/" aria-label="Moda do Bem, início"><img src="/static/logo-moda-do-bem.svg" alt="" width="70" height="42"></a>'+
    '<h1>'+h(title)+'</h1><p class="auth-lede">'+h(description)+'</p>'+content+'</section></div>';
}

export function authPage(path, csrf, values={}, options={}) {
  const register=path==='/cadastro', reset=path==='/redefinir', recover=path==='/recuperar', resend=path==='/reenviar-confirmacao';
  const query=options.destination?'?destino=doar':'';
  const field=options.errorField;
  const email=input('E-mail','email','email','autocomplete="email" maxlength="254"',values.email,field);
  const strength='<div class="password-guide"><small id="password-guidance">Use de 10 a 128 caracteres. Uma frase-senha longa facilita memorizar.</small>'+
    '<label data-strength hidden>Força estimada <meter min="0" max="4" value="0"></meter><span></span></label></div>';
  const alt='<div class="auth-links">';
  let title, description, fields, submit, links;

  if (register) {
    title='Crie sua conta';
    description='Acompanhe as entregas e confira os pontos de cada doação aprovada.';
    fields=input('Nome completo','name','text','autocomplete="name" minlength="2" maxlength="100"',values.name,field)+email+
      password('Senha','password',true,field)+strength+password('Confirme a senha','password_confirmation',true,field)+
      check('Li os <a href="/termos">termos de uso</a>.','terms',values.terms==='1',true)+
      check('Li a <a href="/privacidade">política de privacidade</a>.','privacy',values.privacy==='1',true);
    submit='Criar conta';
    links='Já tem conta? '+link('Entrar','/entrar'+query);
  } else if (reset) {
    title='Escolha uma nova senha';
    description='Depois de salvar, você poderá entrar novamente com a nova senha.';
    fields=password('Nova senha','password',true,field)+strength+password('Confirme a nova senha','password_confirmation',true,field);
    submit='Salvar senha';
    links=link('Voltar ao login','/entrar'+query);
  } else if (recover||resend) {
    title=recover?'Recupere seu acesso':'Solicite um novo código';
    description=recover?'Informe o e-mail da sua conta para receber as instruções de recuperação.':
      'Informe o e-mail que você usou no cadastro. Se houver uma confirmação pendente, enviaremos um novo código.';
    fields=email;
    submit=recover?'Recuperar acesso':'Enviar código';
    links=link('Voltar ao login','/entrar'+query);
  } else {
    title='Entre na sua conta';
    description='Consulte suas doações, seus pontos e suas recompensas.';
    fields=email+password('Senha','password',false,field);
    submit='Entrar';
    links='Primeira vez por aqui? '+link('Criar conta','/cadastro'+query)+(options.cloud?
      link('Esqueci minha senha','/recuperar'+query):'')+(options.otp?link('Reenviar confirmação','/reenviar-confirmacao'+query):'');
  }
  return shell(title,description,form(path+query,csrf,fields,submit,{attrs:'data-auth-form'})+alt+links+'</div>');
}

export function codePage(state, csrf, digits, wait, error=false) {
  const recovery=state.kind==='recovery';
  const route=recovery?'/recuperar/codigo':'/verificar-email';
  const title=recovery?'Confirme sua recuperação':'Verifique seu e-mail';
  const description='Se o endereço estiver elegível, o código chegará em '+maskEmail(state.email)+'.';
  const code='<label class="auth-field" for="otp"><span>Código de '+digits+' dígitos</span>'+
    '<input id="otp" name="code" type="text" class="otp-input" inputmode="numeric" autocomplete="one-time-code" spellcheck="false" '+
    'pattern="[0-9]{'+digits+'}" maxlength="'+digits+'" required'+(error?' aria-invalid="true" autofocus':'')+'></label>';
  const footer=state.sends>=4?'<p>O limite desta solicitação foi atingido.</p>':
    '<p data-cooldown="'+wait+'">'+(wait?'Você pode solicitar outro código em '+wait+' s.':'Pode solicitar um novo código.')+'</p>'+
    form(route+'/reenviar',csrf,'','Reenviar código',{style:'secondary',attrs:'data-resend-form'});
  return shell(title,description,form(route,csrf,code,'Verificar código',{attrs:'data-auth-form'})+
    '<div class="auth-resend">'+footer+'</div><div class="auth-links">'+
    link('Corrigir endereço',(recovery?'/recuperar':'/cadastro')+(state.donate?'?destino=doar':''))+
    link('Voltar ao login','/entrar')+link('O código não chegou','/ajuda#codigo')+'</div>');
}
