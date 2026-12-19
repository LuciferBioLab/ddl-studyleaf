const csv=(()=>{
 function encode(rows){return '\uFEFF'+rows.map(row=>row.map(v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+@\-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')}
 function parse(text){text=text.replace(/^\uFEFF/,'');let rows=[],row=[],v='',q=false,end=false;for(let i=0;i<=text.length;i++){
  const c=i===text.length?'\n':text[i];if(q){if(c!=='"')v+=c;else if(text[i+1]==='"'){i++;v+='"'}else{q=false;end=true}continue}
  if(c===','||c==='\r'||c==='\n'){row.push(v);v='';end=false;if(c!==','){if(row.some(s=>s.trim()))rows.push(row);row=[]}continue}
  if(end||(c==='"'&&v))throw Error('CSV 引号位置不正确。');if(c==='"')q=true;else v+=c;
 }if(q)throw Error('CSV 引号没有闭合。');return rows}
 return {encode,parse};
})();
if(typeof module!=='undefined')module.exports=csv;
