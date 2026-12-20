'use strict';
// Original practice items grouped by Spotlight 4 module.
const topics={};
function unit(id,label,why){
  const items=[];
  topics[id]={label,items};
  return (text,answer,wrong,hint=why)=>items.push({text,answer,options:[answer,...wrong],hint});
}
function pairs(id,label,why,rows){
  const add=unit(id,label,why);
  for(const [text,answer,...wrong] of rows)add(text,answer,wrong);
}
function vocab(id,label,words){
  const add=unit(id,label,'Запомни эту пару слов.');
  const keys=Object.keys(words);
  keys.forEach((k,i)=>add('Выбери перевод. '+words[k],k,[keys[(i+1)%keys.length],keys[(i+3)%keys.length]]));
}
vocab('place','1 · Предлоги места',{on:'на поверхности',under:'под',behind:'позади','in front of':'перед','next to':'рядом с',in:'внутри',between:'между'});
vocab('numbers','1 · Числа от 60 до 100',{sixty:'60','sixty-six':'66',seventy:'70','seventy-two':'72',eighty:'80','eighty-nine':'89',ninety:'90','ninety-five':'95','one hundred':'100'});
vocab('jobs','2 · Профессии',{baker:'пекарь',nurse:'медсестра',waiter:'официант',vet:'ветеринар',postman:'почтальон',pilot:'пилот',driver:'водитель',teacher:'учитель'});
vocab('often','2 · Как часто?',{'how often':'как часто',always:'всегда',usually:'обычно',sometimes:'иногда',never:'никогда','twice a week':'дважды в неделю','once a day':'раз в день'});
const obligation=unit('duty','2 · Have to / has to','С he, she, it ставим has to. С I, you, we, they ставим have to.');
for(const [a,b] of [['I','Tom'],['We','She'],['They','Dad'],['You','A nurse'],['My friends','He']]){
  obligation(a+' ___ get up early.','have to',['has to','having to']);
  obligation(b+' ___ work on Saturdays.','has to',['have to','having to']);
}
const q=unit('quantity','3 · Many / much / a lot of','Перед существительным нужна полная форма a lot of. Она подходит и для предметов, и для веществ.');
const foods=['apples','eggs','oranges','sandwiches','lemons','potatoes','pears','carrots','tomatoes','bananas','biscuits','onions'];
const stuff=['milk','water','rice','cheese','juice','bread','flour','sugar','butter','honey','salt','tea'];
foods.forEach((f,i)=>{
  const u=stuff[i],end=['do we need?','is left?','would you like?'][i%3];
  q('How ___ '+f+' '+end.replace('is left','are left'),'many',['much','a lot of'],'Отдельные предметы можно посчитать. Во множественном числе спрашиваем How many?');
  q('How ___ '+u+' '+end,'much',['many','a lot of'],'Здесь речь о количестве продукта без счёта по штукам. Спрашиваем How much?');
  q('We have ___ '+(i%2?u:f)+' in the kitchen.','a lot of',['a lot',i%2?'many':'much']);
});
const permission=unit('may','3 · May I …?','Когда вежливо спрашиваем разрешения, после May I ставим глагол без to.');
for(const [v,obj] of [['have','some soup'],['take','an apple'],['open','the window'],['use','your pen'],['try','this cake'],['sit','here']])
  permission('May I ___ '+obj+'?',v,['to '+v,v+'s']);
const time=unit('tenses','1, 4 · Present Simple и Continuous','О привычке говорим в Present Simple, о действии прямо сейчас — в Present Continuous.');
for(const [who,v,ing,obj] of [['Ben','play','playing','tennis'],['Anna','read','reading','a book'],['My cat','drink','drinking','milk'],['Tom','ride','riding','a bike'],['Mum','make','making','lunch'],['My dog','run','running','in the park']]){
  time(who+' ___ '+obj+' every day.',v+'s',[v,ing]);
  time('Look! '+who+' ___ '+obj+' right now.','is '+ing,[v,ing]);
}
pairs('must','4 · Must / mustn’t','Must означает «нужно», mustn’t — «нельзя».',[
 ['Не корми животных. You ___ feed the animals.',"mustn’t",'must'],
 ['Нужно закрыть ворота. You ___ close the gate.','must','mustn’t'],
 ['Нельзя шуметь. You ___ make noise.','mustn’t','must'],
 ['Нужно вымыть руки. You ___ wash your hands.','must','mustn’t'],
 ['Нельзя трогать змею. You ___ touch the snake.','mustn’t','must'],
 ['Нужно оставаться на тропинке. We ___ stay on the path.','must','mustn’t']]);
const comp=unit('compare','4 · Сравнительная степень','При сравнении двух предметов с than нужна сравнительная степень.');
const sup=unit('best','7 · Превосходная степень','Для признака «самый» выбираем превосходную степень.');
for(const [v,c,s] of [['tall','taller','tallest'],['big','bigger','biggest'],['small','smaller','smallest'],['heavy','heavier','heaviest'],['fast','faster','fastest'],['good','better','best'],['young','younger','youngest'],['happy','happier','happiest']]){
  comp('Leo is ___ than Max. ('+v+')',c,[s,v]);
  sup('Leo is the ___ of all the players. ('+v+')',s,[v,c]);
}
vocab('months','4 · Месяцы',{January:'январь',February:'февраль',March:'март',April:'апрель',May:'май',June:'июнь',July:'июль',August:'август',September:'сентябрь',October:'октябрь',November:'ноябрь',December:'декабрь'});
vocab('dates','5 · Даты и порядковые числительные',{first:'первый',second:'второй',third:'третий',fourth:'четвёртый',fifth:'пятый',eighth:'восьмой',ninth:'девятый',twelfth:'двенадцатый',twentieth:'двадцатый','twenty-first':'двадцать первый'});
const was=unit('was','5 · Was / were','В прошедшем времени с I, he, she, it ставим was. С you, we, they ставим were.');
for(const [a,b] of [['I','You'],['Tom','We'],['She','They'],['He','The boys'],['My friend','My friends']]){
  was(a+' ___ at school yesterday.','was',['were','is']);
  was(b+' ___ at home last night.','were',['was','are']);
}
for(const regular of [true,false]){
  const past=unit(regular?'regular':'irregular',regular?'6 · Past Simple, правильные глаголы':'7 · Past Simple, неправильные глаголы',regular?'Для прошедшего времени добавляем -ed. После согласной y меняется на i.':'Здесь нужна вторая форма неправильного глагола.');
  const rows=regular?['play played chess','watch watched TV','visit visited London','help helped Dad','clean cleaned my room','open opened the box','carry carried a bag','study studied English']:['go went home','see saw a fox','eat ate a pear','buy bought a ticket','find found a key','swim swam in the sea','write wrote a letter','take took a photo','make made a cake','have had a picnic'];
  for(const row of rows){
    const [v,p,...obj]=row.split(' ');
    past('Yesterday I ___ '+obj.join(' ')+'.',p,[v,'will '+v]);
    past('Did you ___ '+obj.join(' ')+' yesterday?',v,[p,'to '+v],'После did нужен глагол в начальной форме без to.');
  }
}
const future=unit('future','8 · Going to и Future Simple','Для планов используем am/is/are going to. После will нужен глагол без to.');
for(const [who,be,act] of [['I','am','travel'],['He','is','swim'],['We','are','camp'],['She','is','dance'],['They','are','sail'],['You','are','sing']]){
  future(who+' ___ going to '+act+' tomorrow.',be,['am','is','are'].filter(x=>x!==be));
  future(who+' will ___ next week.',act,['to '+act,act+'s']);
}
pairs('questions','8 · Вопросительные слова','Подбери вопрос к ответу. Обрати внимание на место, время, причину или человека.',[
 ['___ do you live? — In Moscow.','Where','When','Who'],['___ is your birthday? — In May.','When','Who','Why'],['___ is that boy? — My brother.','Who','When','Where'],['___ are you happy? — Because it is Friday.','Why','What','Where'],['___ do you get to school? — By bus.','How','Who','When'],['___ is in your bag? — A book.','What','When','Why']]);
module.exports=topics;
