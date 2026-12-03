import { el,button } from './dom.js';
import { getLocale } from '../i18n/registry.js';
import { communityId,communityRequest } from '../services/community.js';
import { communityConfig } from '../config/community.js';

const words={
  ko:{
    title:'결제 경험 공유',intro:'이 매장에서 Apple Pay로 결제해 보셨나요? 결제 경험을 간단히 알려주세요.',
    question:'결제 결과',success:'결제 성공',failure:'결제 실패',counts:'이용자 제보',
    paymentHint:'같은 브라우저에서는 매장당 한 번 제보할 수 있으며, 다시 선택하면 결과가 변경됩니다.',
    comments:'댓글',commentIntro:'실제 방문 경험을 다른 이용자와 공유해 주세요.',
    nickname:'닉네임',password:'비밀번호 (6~64자)',passwordConfirm:'비밀번호 확인',newPassword:'새 비밀번호 (6~64자)',legacyDelete:'기존 댓글은 이 브라우저에서 삭제할 수 있습니다.',
    placeholder:'댓글을 입력하세요…',replyPlaceholder:'답글을 입력하세요…',
    passwordHint:'닉네임과 비밀번호는 필수입니다. 비밀번호는 수정·삭제에 사용됩니다. 댓글 옆에 일부 IP 주소가 표시됩니다.',
    passwordEditHint:'작성할 때 사용한 비밀번호를 입력하세요.',submit:'게시',reply:'답글 달기',replying:'답글 작성',
    like:'좋아요',liked:'좋아요 취소',latest:'최신순',popular:'좋아요순',
    empty:'아직 댓글이 없습니다. 첫 댓글을 남겨보세요.',
    paymentPublished:'결제 제보가 즉시 반영되었습니다.',commentPublished:'댓글이 등록되었습니다.',
    replyPublished:'답글이 등록되었습니다.',updated:'댓글이 수정되었습니다.',deleted:'댓글이 삭제되었습니다.',
    reported:'신고가 접수되었습니다.',error:'연결할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    invalid:'매장 식별 정보를 확인할 수 없어 제보를 등록할 수 없습니다.',
    unconfigured:'제보 서비스 연결을 준비 중입니다.',rate:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
    officialOnly:'결제 제보는 운영 사이트에서 할 수 있습니다.',
    openOfficial:'운영 사이트에서 매장 찾기',
    paymentSavedRefreshFailed:'결제 제보는 저장되었습니다. 최신 집계는 이 화면을 다시 열어 확인해 주세요.',
    storage:'브라우저 저장소를 허용해야 댓글을 작성할 수 있습니다.',
    badPassword:'비밀번호가 올바르지 않습니다.',invalidPassword:'닉네임은 1~40자, 비밀번호는 6~64자로 입력해 주세요.',
    duplicate:'같은 내용이 이미 등록되었거나 작성 제한에 도달했습니다. 잠시 후 다시 시도해 주세요.',
    invalidDepth:'답글은 최대 3단계까지만 작성할 수 있습니다.',parentMissing:'답글을 작성할 댓글을 찾을 수 없습니다.',
    edit:'수정',delete:'삭제',report:'신고',cancel:'취소',save:'저장',more:'더 보기',
    confirmDelete:'이 댓글을 삭제하시겠습니까?',confirmReport:'이 댓글을 신고하시겠습니까?',
    deletedComment:'삭제된 댓글입니다.',edited:'수정됨',justNow:'방금 전',
    disclaimer:'이용자 제보는 참고 정보이며, 모든 카드·단말기에서 결제가 가능하다는 보장은 아닙니다.'
  },
  en:{
    title:'Share a payment experience',intro:'Have you used Apple Pay at this store? Share what happened.',
    officialOnly:'You can submit payment reports on the live PayKR site.',
    openOfficial:'Find this store on PayKR',
    paymentSavedRefreshFailed:'Your report was saved. Reopen this store to see the updated totals.',
    question:'Payment result',success:'Payment succeeded',failure:'Payment failed',counts:'Community reports',
    paymentHint:'One report per store from this browser. Choose again to update your result.',
    comments:'Comments',commentIntro:'Share your visit experience with other visitors.',
    nickname:'Nickname',password:'Password (6–64 characters)',passwordConfirm:'Confirm password',newPassword:'New password (6–64 characters)',legacyDelete:'This older comment can be deleted from this browser.',
    placeholder:'Write a comment…',replyPlaceholder:'Write a reply…',
    passwordHint:'Nickname and password are required for editing or deleting. A partial IP address is displayed next to your comment.',
    passwordEditHint:'Enter the password used when this comment was posted.',submit:'Post',reply:'Reply',replying:'Write a reply',
    like:'Like',liked:'Unlike',latest:'Recent',popular:'Most liked',
    empty:'No comments yet. Start the conversation.',
    paymentPublished:'Your payment report is now visible.',commentPublished:'Comment posted.',
    replyPublished:'Reply posted.',updated:'Comment updated.',deleted:'Comment deleted.',
    reported:'Report received.',error:'Could not connect. Please try again shortly.',
    invalid:'Store identification is unavailable.',unconfigured:'The reporting service is being configured.',
    rate:'Too many requests. Try again shortly.',storage:'Browser storage is required to post a comment.',
    badPassword:'Incorrect password.',invalidPassword:'Use a nickname of 1–40 characters and a password of 6–64 characters.',
    duplicate:'This content was already posted or you reached a posting limit. Try again shortly.',
    invalidDepth:'Replies are limited to three levels.',parentMissing:'The comment you are replying to could not be found.',
    edit:'Edit',delete:'Delete',report:'Report',cancel:'Cancel',save:'Save',more:'More',
    confirmDelete:'Delete this comment?',confirmReport:'Report this comment?',
    deletedComment:'This comment was deleted.',edited:'Edited',justNow:'Just now',
    disclaimer:'Community reports are informational and do not guarantee acceptance with every card or terminal.'
  }
};

function field(tag,label,max,value='',required=true){
  const node=el(tag);node.placeholder=label;node.setAttribute('aria-label',label);node.maxLength=max;node.value=value;node.required=required;return node;
}
function passwordField(w,label=w.password){
  const node=field('input',label,64,'',true);node.type='password';node.minLength=6;node.autocomplete='new-password';return node;
}
function timeValue(value){
  if(!value)return NaN;
  const normalized=/Z$|[+-]\d\d:\d\d$/.test(value)?value:value.replace(' ','T')+'Z';
  return new Date(normalized).getTime();
}
function relativeTime(value,lang,w){
  const stamp=timeValue(value),delta=Math.max(0,Date.now()-stamp);
  if(!Number.isFinite(stamp))return value||'';
  if(delta<45000)return w.justNow;
  const units=[['year',31536000000],['month',2592000000],['week',604800000],['day',86400000],['hour',3600000],['minute',60000]];
  const [unit,size]=units.find(([,ms])=>delta>=ms)||units[units.length-1];
  const amount=Math.max(1,Math.floor(delta/size));
  try{return new Intl.RelativeTimeFormat(lang==='ko'?'ko':'en',{numeric:'auto'}).format(-amount,unit);}catch{return `${amount}${lang==='ko'?'일 전':'d ago'}`;}
}
function sortTree(items,mode){
  const nodes=new Map(items.map(item=>[item.id,{...item,children:[]}]));
  const roots=[];
  for(const node of nodes.values()){
    const parent=node.parentId?nodes.get(node.parentId):null;
    if(parent)parent.children.push(node);else roots.push(node);
  }
  const byTime=(a,b)=>(timeValue(a.createdAt)||0)-(timeValue(b.createdAt)||0);
  const sortChildren=node=>{node.children.sort(byTime);node.children.forEach(sortChildren);};
  roots.forEach(sortChildren);
  if(mode==='likes')roots.sort((a,b)=>b.likes-a.likes||byTime(b,a));
  else roots.sort((a,b)=>byTime(b,a));
  return roots;
}

export function renderCommunityPanel(record){
  const lang=getLocale()==='ko'?'ko':'en',w=words[lang];
  const box=el('section',undefined,'paykr-community');
  const id=communityId(record);
  const site=new URL(communityConfig.siteBase);
  const wrongOrigin=Boolean(id&&communityConfig.apiBase&&site.origin!==location.origin);
  const available=Boolean(id&&communityConfig.apiBase&&!wrongOrigin);
  box.append(el('h3',w.title),el('p',w.intro,'community-intro'));
  if(wrongOrigin){
    if(record.name)site.searchParams.set('q',record.name);
    site.searchParams.set('lang',getLocale());
    const open=el('a',w.openOfficial);
    open.href=site.href;
    box.append(el('p',w.officialOnly,'community-notice'),open);
    return box;
  }
  if(!available)box.append(el('p',id?w.unconfigured:w.invalid,'community-notice'));

  const status=el('p',undefined,'community-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const result=el('p',available?'':'','community-counts');
  const actions=el('div',undefined,'paykr-community-actions community-payment-actions');
  const commentList=el('div',undefined,'paykr-community-list');
  const commentCount=el('span','0','community-comment-count');
  let busy=false,revision=0,sortMode='latest',currentComments=[];

  async function submit(payload,done){
    if(!available||busy)return;
    busy=true;box.setAttribute('aria-busy','true');updateControls();
    try{
      const data=await communityRequest(id,payload);
      if(payload.type==='payment'){
        if(data.status!=='published'){status.textContent=w.error;return;}
        updatePaymentSelection({outcome:payload.outcome});
        status.textContent=w.paymentPublished;
        if(!await load({keepStatus:true}))status.textContent=w.paymentSavedRefreshFailed;
        return;
      }
      else if(payload.type==='comment')status.textContent=w.commentPublished;
      else if(payload.type==='reply')status.textContent=w.replyPublished;
      else if(payload.type==='edit')status.textContent=w.updated;
      else if(payload.type==='delete')status.textContent=w.deleted;
      else if(payload.type==='report')status.textContent=w.reported;
      else if(payload.type==='like')status.textContent='';
      done?.();await load();
    }catch(e){failure(e);}
    finally{busy=false;box.removeAttribute('aria-busy');updateControls();}
  }

  const successButton=button(w.success,()=>submit({type:'payment',outcome:'success'}),'community-payment-button community-payment-success');
  const failureButton=button(w.failure,()=>submit({type:'payment',outcome:'failure'}),'community-payment-button community-payment-failure');
  actions.append(successButton,failureButton);

  const sortLatest=button(w.latest,()=>{sortMode='latest';renderComments();},'community-sort-button is-active');
  const sortPopular=button(w.popular,()=>{sortMode='likes';renderComments();},'community-sort-button');
  const sortBar=el('div',undefined,'community-sort');sortBar.append(sortLatest,sortPopular);
  const listHeader=el('div',undefined,'community-list-header');
  listHeader.append(el('h3',w.comments),commentCount,sortBar);

  const nick=field('input',w.nickname,40,'',true);
  const pass=passwordField(w);
  const body=field('textarea',w.placeholder,1000,'',true);
  const form=el('form',undefined,'community-review-form');
  const credentials=el('div',undefined,'community-credentials');credentials.append(nick,pass);
  const send=button(w.submit,()=>{},'community-submit-button');send.type='submit';
  form.append(credentials,body,el('small',w.passwordHint,'community-field-hint'),send);
  form.onsubmit=e=>{
    e.preventDefault();
    submit({type:'comment',nickname:nick.value.trim(),password:pass.value,body:body.value},()=>{nick.value='';pass.value='';body.value='';});
  };

  function updateControls(){
    for(const control of box.querySelectorAll('button,input,textarea'))control.disabled=!available||busy;
  }
  function updatePaymentSelection(mineData){
    const selected=mineData?.outcome||'';
    successButton.classList.toggle('is-selected',selected==='success');
    failureButton.classList.toggle('is-selected',selected==='failure');
    successButton.setAttribute('aria-pressed',String(selected==='success'));
    failureButton.setAttribute('aria-pressed',String(selected==='failure'));
  }
  function failure(e){
    status.textContent=({RATE_LIMIT:w.rate,STORAGE:w.storage,DUPLICATE_OR_LIMIT:w.duplicate,BAD_PASSWORD:w.badPassword,INVALID_PASSWORD:w.invalidPassword,INVALID_BODY:w.invalidPassword,INVALID_REPLY_DEPTH:w.invalidDepth,PARENT_NOT_FOUND:w.parentMissing})[e.message]||w.error;
  }

  function makeCredentials(nicknameValue='',passwordLabel=w.password){
    const row=el('div',undefined,'community-credentials');
    const n=field('input',w.nickname,40,nicknameValue,true);
    const p=passwordField(w,passwordLabel);
    row.append(n,p);return {row,nickname:n,password:p};
  }
  function openReply(item,host){
    const f=el('form',undefined,'community-inline-form community-reply-form');
    const creds=makeCredentials();
    const text=field('textarea',`${w.replyPlaceholder} @${item.nickname}`,1000,'',true);
    const buttons=el('div',undefined,'community-form-actions');
    const post=button(w.submit,()=>{});post.type='submit';
    const cancel=button(w.cancel,()=>host.replaceChildren(),'community-text-button');
    buttons.append(post,cancel);f.append(creds.row,text,buttons);
    f.onsubmit=e=>{e.preventDefault();submit({type:'reply',parentId:item.id,nickname:creds.nickname.value.trim(),password:creds.password.value,body:text.value},()=>host.replaceChildren());};
    host.replaceChildren(f);creds.nickname.focus();
  }
  function openEditor(item,host,mode){
    const f=el('form',undefined,'community-inline-form community-edit-form');
    const creds=makeCredentials(mode==='edit'?item.nickname:'',mode==='edit'?(item.legacy?w.newPassword:w.passwordConfirm):w.password);
    if(mode==='edit'){
      const text=field('textarea',w.placeholder,1000,item.body,true);
      const buttons=el('div',undefined,'community-form-actions');
      const save=button(w.save,()=>{});save.type='submit';
      const cancel=button(w.cancel,()=>host.replaceChildren(),'community-text-button');
      buttons.append(save,cancel);f.append(creds.row,text,buttons);
      f.onsubmit=e=>{e.preventDefault();submit({type:'edit',commentId:item.id,nickname:creds.nickname.value.trim(),password:creds.password.value,body:text.value},()=>host.replaceChildren());};
    }else{
      const prompt=el('small',item.legacy&&item.own?w.legacyDelete:w.passwordEditHint,'community-field-hint');
      if(item.legacy&&item.own){creds.password.required=false;creds.password.hidden=true;}
      const buttons=el('div',undefined,'community-form-actions');
      const remove=button(w.delete,()=>{});remove.type='submit';remove.className='community-delete-button';
      const cancel=button(w.cancel,()=>host.replaceChildren(),'community-text-button');
      buttons.append(remove,cancel);f.append(prompt,creds.password,buttons);
      f.onsubmit=e=>{e.preventDefault();if(!window.confirm(w.confirmDelete))return;submit({type:'delete',commentId:item.id,password:creds.password.value},()=>host.replaceChildren());};
    }
    host.replaceChildren(f);creds.password.focus();
  }
  function renderItem(item){
    const row=el('article',undefined,`community-comment community-comment-depth-${item.depth}`);
    const avatar=el('span',item.deleted?'':(item.nickname||'?').slice(0,1).toUpperCase(),'community-avatar');avatar.setAttribute('aria-hidden','true');
    const content=el('div',undefined,'community-comment-content');
    const header=el('div',undefined,'community-comment-header');
    const author=el('strong',item.deleted?'PayKR':item.nickname,'community-comment-author');
    const ipPrefix=!item.deleted&&item.ipPrefix?el('span',item.ipPrefix,'community-comment-ip'):null;
    const stamp=el('time',relativeTime(item.createdAt,lang,w),'community-comment-time');
    stamp.dateTime=item.createdAt;
    const like=button(item.likedByMe?'♥':'♡',()=>submit({type:'like',commentId:item.id,liked:!item.likedByMe}),'community-heart');
    like.setAttribute('aria-label',item.likedByMe?w.liked:w.like);like.setAttribute('aria-pressed',String(Boolean(item.likedByMe)));
    like.disabled=!available||busy||item.deleted;
    const likeCount=el('span',String(item.likes||0),'community-like-count');
    const likeGroup=el('div',undefined,'community-like-group');likeGroup.append(like,likeCount);
    header.append(author);if(ipPrefix)header.append(ipPrefix);header.append(stamp,likeGroup);
    const message=el('p',item.deleted?w.deletedComment:item.body,'community-comment-body');
    content.append(header,message);

    const controls=el('div',undefined,'community-comment-actions');
    const replyHost=el('div',undefined,'community-reply-host');
    const editHost=el('div',undefined,'community-edit-host');
    if(!item.deleted&&item.depth<3)controls.append(button(w.reply,()=>openReply(item,replyHost),'community-text-button'));
    if(!item.deleted){
      const canEdit=!item.legacy||item.own;
      if(canEdit){
        const more=button('···',()=>{menu.hidden=!menu.hidden;},'community-more-button');more.setAttribute('aria-label',w.more);
        const menu=el('div',undefined,'community-comment-menu');menu.hidden=true;
        menu.append(button(w.edit,()=>{menu.hidden=true;openEditor(item,editHost,'edit');},'community-text-button'));
        menu.append(button(w.delete,()=>{menu.hidden=true;openEditor(item,editHost,'delete');},'community-text-button community-delete-text'));
        menu.append(button(w.report,()=>{menu.hidden=true;if(window.confirm(w.confirmReport))submit({type:'report',commentId:item.id});},'community-text-button'));
        controls.append(more,menu);
      }else controls.append(button(w.report,()=>{if(window.confirm(w.confirmReport))submit({type:'report',commentId:item.id});},'community-text-button'));
    }
    content.append(controls,replyHost,editHost);
    row.append(avatar,content);
    if(item.children.length){
      const replies=el('div',undefined,'community-replies');
      item.children.forEach(child=>replies.append(renderItem(child)));
      row.append(replies);
    }
    return row;
  }
  function renderComments(){
    sortLatest.classList.toggle('is-active',sortMode==='latest');
    sortPopular.classList.toggle('is-active',sortMode==='likes');
    sortLatest.setAttribute('aria-pressed',String(sortMode==='latest'));
    sortPopular.setAttribute('aria-pressed',String(sortMode==='likes'));
    commentList.replaceChildren();
    const tree=sortTree(currentComments,sortMode);
    if(!tree.length)commentList.append(el('p',w.empty,'community-empty'));
    else tree.forEach(item=>commentList.append(renderItem(item)));
  }
  async function load({keepStatus=false}={}){
    if(!available)return;
    const v=++revision;
    try{
      const data=await communityRequest(id);if(v!==revision)return;
      result.textContent=`${w.counts} · ${w.success} ${data.success} / ${w.failure} ${data.failure}`;
      updatePaymentSelection(data.mine);
      currentComments=Array.isArray(data.comments)?data.comments:[];
      commentCount.textContent=String(data.commentCount??currentComments.filter(item=>!item.deleted).length);
      renderComments();updateControls();
      return true;
    }catch(e){
      if(v===revision&&!keepStatus){result.textContent=w.error;failure(e);}
      return false;
    }
  }

  box.append(el('p',w.question,'community-question'),actions,el('small',w.paymentHint,'community-field-hint'),result,el('small',w.disclaimer,'community-field-hint'),status);
  box.append(listHeader,commentList,el('p',w.commentIntro,'community-intro'),form);
  updateControls();if(available)load();return box;
}
