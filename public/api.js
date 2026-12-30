// Panel sunucusuyla konuşan ortak fonksiyon (site ve /yonetimpanel kullanır)
window.vvApi=async(yol,veri,token)=>{let r;const git=()=>fetch('https://br-nameless-shadow-bh6uxq2k-panel.compute.c-10.eu-central-1.aws.neon.tech/'+yol,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(veri||{})});
try{r=await git()}catch{if(!['durum','medya','istekler','program'].includes(yol))throw Error('Bağlantı kurulamadı, tekrar deneyin.');await new Promise(t=>setTimeout(t,1500));try{r=await git()}catch{throw Error('Bağlantı kurulamadı.')}}
const j=await r.json().catch(()=>({}));if(!r.ok){const e=Error(j.hata||'Bir sorun oldu, tekrar deneyin.');e.kod=r.status;throw e}return j};
