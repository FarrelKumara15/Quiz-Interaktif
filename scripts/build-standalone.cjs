const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'../dist');
let html=fs.readFileSync(path.join(base,'index.html'),'utf8');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+fs.readFileSync(path.join(base,'style.css'),'utf8')+'</style>');
for(const file of ['questions.js','engine.js','app.js'])html=html.replace('<script src="'+file+'"></script>',()=>'<script>'+fs.readFileSync(path.join(base,file),'utf8')+'</script>');
fs.writeFileSync(path.resolve(__dirname,'../index.html'),html);
console.log('index.html siap dibuka langsung di browser.');
