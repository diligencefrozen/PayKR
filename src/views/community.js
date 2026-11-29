import { el,button } from './dom.js';
import { getLocale } from '../i18n/registry.js';
import { communityId,communityRequest } from '../services/community.js';
import { communityConfig } from '../config/community.js';
const words={
  ko:{title:'매장 리뷰',question:'애플페이로 결제하셨나요?',success:'결제 성공',failure:'결제 실패',counts:'공개 결제 후기',comments:'이용 후기',nickname:'익명 닉네임',placeholder:'결제 경험이나 매장 이용 후기를 남겨 주세요.',submit:'리뷰 등록',pendingNotice:'등록되었습니다.',error:'연결할 수 없습니다. 다시 시도해 주세요.',refresh:'새로고침',empty:'아직 공개된 리뷰가 없습니다. 첫 후기를 남겨 보세요.',invalid:'매장 식별 정보를 확인할 수 없어 리뷰를 등록할 수 없습니다.',unconfigured:'리뷰 서비스 연결 준비 중입니다.',rate:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',storage:'브라우저 저장소를 허용해야 익명 리뷰를 등록할 수 있습니다.',disclaimer:'이용자 후기는 실제 결제 가능 여부를 보장하지 않습니다.',mine:'내 결제 후기',pending:'검토 대기',published:'공개',loading:'불러오는 중…'},
  en:{title:'Store reviews',question:'Did you pay with Apple Pay?',success:'Payment succeeded',failure:'Payment failed',counts:'Published payment experiences',comments:'Visitor reviews',nickname:'Anonymous nickname',placeholder:'Share your payment or store experience.',submit:'Post review',pendingNotice:'Submitted.',error:'Could not connect. Please retry.',refresh:'Refresh',empty:'No public reviews yet. Be the first to leave one.',invalid:'Store identification is unavailable.',unconfigured:'Review service setup in progress.',rate:'Too many requests. Try again shortly.',storage:'Browser storage is required to post anonymous reviews.',disclaimer:'User reviews do not guarantee payment acceptance.',mine:'Your payment experience',pending:'Pending',published:'Published',loading:'Loading…'}
};
const extra={
  ko:{password:'비밀번호 (6~64자)',passwordHint:'후기 수정·삭제에 사용됩니다. 다른 서비스의 비밀번호를 사용하지 마세요.',limit:'매장당 후기 1개 · 중복 작성 제한',duplicate:'이미 작성했거나 작성 제한에 도달했습니다. 잠시 후 다시 시도하거나 기존 후기를 수정하세요.',badPassword:'비밀번호가 올바르지 않습니다.',edit:'수정',delete:'삭제',report:'신고',cancel:'취소',save:'저장',deleted:'후기가 삭제되었습니다.',reported:'신고가 접수되었습니다.',confirmDelete:'이 후기를 삭제하시겠습니까?',confirmReport:'이 후기를 신고하시겠습니까?',legacy:'이전 후기는 원래 작성한 브라우저에서 수정하여 비밀번호를 설정할 수 있습니다.',own:'이미 이 매장에 후기를 작성했습니다. 기존 후기를 수정할 수 있습니다.',edited:'수정됨',privacy:'닉네임 뒤의 코드는 IP가 아닌 익명 브라우저 식별코드입니다.'},
  en:{password:'Password (6–64 characters)',passwordHint:'Used to edit or delete your review. Do not reuse a password from another service.',limit:'One review per store · duplicate posting restricted',duplicate:'You already posted or reached a posting limit. Edit your review or try later.',badPassword:'Incorrect password.',edit:'Edit',delete:'Delete',report:'Report',cancel:'Cancel',save:'Save',deleted:'Review deleted.',reported:'Report received.',confirmDelete:'Delete this review?',confirmReport:'Report this review?',legacy:'Legacy reviews can be edited in the original browser to set a password.',own:'You already reviewed this store. You can edit your review.',edited:'Edited',privacy:'The code after the nickname is an anonymous browser identifier, not an IP address.'}
};
function field(tag,label,max,value=''){
  const node=el(tag);node.placeholder=label;node.setAttribute('aria-label',label);node.maxLength=max;node.value=value;node.required=true;return node;
}
function passwordField(w){const node=field('input',w.password,64);node.type='password';node.minLength=6;node.autocomplete='off';return node;}
export function renderCommunityPanel(record){
  const lang=getLocale()==='ko'?'ko':'en',w={...words[lang],...extra[lang]};
  const box=el('section',undefined,'paykr-community');box.append(el('h3',w.title));
  const id=communityId(record),available=Boolean(id&&communityConfig.apiBase);
  if(!available)box.append(el('p',id?w.unconfigured:w.invalid,'community-notice'));
  const status=el('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const result=el('p',available?w.loading:'');const mine=el('p');const actions=el('div',undefined,'paykr-community-actions');
  const commentList=el('div',undefined,'paykr-community-list');let busy=false,revision=0,hasOwn=false;
  const failure=e=>status.textContent=({RATE_LIMIT:w.rate,STORAGE:w.storage,DUPLICATE_OR_LIMIT:w.duplicate,BAD_PASSWORD:w.badPassword,LEGACY_REVIEW:w.legacy})[e.message]||w.error;
  const form=el('form'),nick=field('input',w.nickname,40,'ㅇㅇ'),pass=passwordField(w),body=field('textarea',w.placeholder,1000);
  const send=button(w.submit,()=>{});send.type='submit';
  form.append(nick,pass,el('small',w.passwordHint),body,el('small',w.limit),send);
  const ownNotice=el('p',w.own);ownNotice.hidden=true;
  function updateControls(){for(const b of box.querySelectorAll('button,input,textarea'))b.disabled=!available||busy;form.hidden=hasOwn;ownNotice.hidden=!hasOwn;}
  function renderItem(item){
    const row=el('article'),tools=el('div',undefined,'paykr-community-actions');
    row.append(el('strong',item.nickname+(item.tag?' ('+item.tag+')':'')),el('small',item.createdAt+(item.updatedAt?' · '+w.edited:'')),el('p',item.body));
    const editor=el('div');
    function openEditor(mode){
      const f=el('form'),p=passwordField(w),n=field('input',w.nickname,40,item.nickname),t=field('textarea',w.placeholder,1000,item.body);
      if(mode==='edit')f.append(n,t);
      if(item.legacy)f.append(el('small',w.legacy));
      f.append(p);
      const ok=button(mode==='edit'?w.save:w.delete,()=>{});ok.type='submit';
      f.append(ok,button(w.cancel,()=>editor.replaceChildren()));
      f.onsubmit=e=>{e.preventDefault();if(mode==='delete'&&!window.confirm(w.confirmDelete))return;submit({type:mode,commentId:item.id,password:p.value,...(mode==='edit'?{nickname:n.value,body:t.value}:{})},()=>editor.replaceChildren());};
      editor.replaceChildren(f);p.focus();
    }
    if(item.editable){tools.append(button(w.edit,()=>openEditor('edit')));if(!item.legacy)tools.append(button(w.delete,()=>openEditor('delete')));}
    tools.append(button(w.report,()=>{if(window.confirm(w.confirmReport))submit({type:'report',commentId:item.id});}));
    row.append(tools,editor);return row;
  }
  async function load(){
    if(!available)return;
    const v=++revision;
    try{
      const data=await communityRequest(id);if(v!==revision)return;
      result.textContent=`${w.counts} · ${w.success} ${data.success} / ${w.failure} ${data.failure}`;
      mine.textContent=data.mine?`${w.mine}: ${w[data.mine.outcome==='success'?'success':'failure']} (${w[data.mine.status==='pending'?'pending':'published']})`:'';
      hasOwn=Boolean(data.ownCommentId);commentList.replaceChildren();if(!data.comments.length)commentList.append(el('p',w.empty));
      for(const item of data.comments)commentList.append(renderItem(item));updateControls();
    }catch(e){if(v===revision){result.textContent=w.error;failure(e);}}
  }
  async function submit(payload,done){
    if(!available||busy)return;busy=true;box.setAttribute('aria-busy','true');updateControls();
    try{const data=await communityRequest(id,payload);status.textContent=data.status==='deleted'?w.deleted:data.status==='reported'?w.reported:w.pendingNotice;done?.();await load();}
    catch(e){failure(e);}finally{busy=false;box.removeAttribute('aria-busy');updateControls();}
  }
  actions.append(button(w.success,()=>submit({type:'payment',outcome:'success'})),button(w.failure,()=>submit({type:'payment',outcome:'failure'})));
  box.append(el('p',w.question),actions,result,mine,el('small',w.disclaimer),status);
  form.onsubmit=e=>{e.preventDefault();if(body.value.trim())submit({type:'comment',nickname:nick.value||'ㅇㅇ',password:pass.value,body:body.value},()=>{body.value='';pass.value='';});};
  nick.required=false;box.append(el('h3',w.comments),el('small',w.privacy),ownNotice,form,commentList);
  updateControls();if(available)load();return box;
}
