export function setupWelcome() {
  const $=id=>document.getElementById(id),dialog=$('welcome-dialog'),key='bloodcut-welcome-seen';
  let seen=false;
  try{seen=localStorage.getItem(key)==='1';}catch{}
  function open(){if(!dialog.open)dialog.showModal();}
  function finish(){seen=true;try{localStorage.setItem(key,'1');}catch{}}
  dialog.addEventListener('close',finish);
  $('welcome-open').onclick=open;
  $('welcome-close').onclick=()=>dialog.close();
  $('welcome-import').onclick=()=>{dialog.close();$('import').click();};
  return {showFirst(){if(!seen)open();}};
}
