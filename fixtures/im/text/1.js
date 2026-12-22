(()=>{const list=['甲', '乙', '丙'],answer=1,explain='甲在第一位，乙在第二位，丙在第三位。';const key='lab-demo-im';
const box=document.getElementById('opts'),why=document.getElementById('why');
function choose(i){[...box.children].forEach((b,j)=>b.className=j===answer?'yes':i===j?'no':'');why.hidden=false;why.textContent=(i===answer?'答对了。':'再看看。')+'答案：'+list[answer]+'。解析：'+explain;try{localStorage.setItem(key,String(i))}catch{}}
list.forEach((s,i)=>{const b=document.createElement('button');b.textContent='ABC'[i]+'.　'+s;b.onclick=()=>choose(i);box.append(b)});
try{const old=localStorage.getItem(key);if(old!==null&&/^[012]$/.test(old))choose(+old)}catch{}
document.getElementById('pic').onclick=()=>{const im=new Image();im.alt='学习卡排列演示图';im.src='pages/demo.png';document.getElementById('img').replaceChildren(im)};})();