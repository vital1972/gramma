'use strict';
const P=require('../core/practice');
const course=require('./curriculum');
const nouns=[
 ['деревня','деревне','деревни','деревню','деревней','в'],
 ['роща','роще','рощи','рощу','рощей','в'],
 ['школа','школе','школы','школу','школой','в'],
 ['поляна','поляне','поляны','поляну','поляной','на'],
 ['река','реке','реки','реку','рекой','на'],
 ['башня','башне','башни','башню','башней','в'],
 ['библиотека','библиотеке','библиотеки','библиотеку','библиотекой','в'],
 ['площадка','площадке','площадки','площадку','площадкой','на'],
 ['остановка','остановке','остановки','остановку','остановкой','на'],
 ['ферма','ферме','фермы','ферму','фермой','на']
];
const bank={
  gender:[['мужской','ключ','ветер','автобус'],['женский','тетрадь','дорога','сирень'],['средний','облако','озеро','письмо']],
  number:[['единственное','цветок','карандаш','ручеёк'],['множественное','деревья','билеты','птицы']],
  declension:[['первое','книга','пчела','звезда'],['второе','зеркало','пароход','город'],['третье','дверь','площадь','метель']],
  conjugation:[['первое','читают','играют','пишут'],['второе','строят','учат','говорят']],
  part:[['существительное','ученик','снег','облако'],['прилагательное','зелёный','весёлый','морозный'],['глагол','читает','рисует','плывёт'],['местоимение','она','мы','они'],['наречие','вчера','сегодня','завтра'],['предлог','возле школы','из дома','под мостом'],['союз','хлеб и сыр','чай и молоко','брат и сестра']]
};
const reasons={
 gender:{мужской:'Подставь «он, мой».',женский:'Подставь «она, моя».',средний:'Подставь «оно, моё».'},
 number:{единственное:'Назван один предмет.',множественное:'Названо несколько предметов.'},
 declension:{первое:'Женский род, окончание -а.',второе:'Мужской род с нулевым окончанием или средний род на -о.',третье:'Женский род, на конце мягкий знак.'},
 conjugation:{первое:'В форме «они» окончание -ут или -ют.',второе:'В форме «они» окончание -ат или -ят.'},
 part:{существительное:'Называет предмет. Кто? Что?',прилагательное:'Называет признак. Какой?',глагол:'Обозначает действие. Что делает?',местоимение:'Указывает на лицо, не называя его.',наречие:'Отвечает на вопрос «когда?».',предлог:'Связывает существительное с другим словом.',союз:'Соединяет однородные члены.'}
};
function pattern(rule,answer,index){
  if(rule==='case'){
    const [base,d,g,a,i,loc]=nouns[index%nouns.length];
    const [phrase,question]={
      именительный:[base,'Что? Найди подлежащее.'],родительный:['около '+g,'Около чего?'],
      дательный:['к '+d,'К чему?'],винительный:['вижу '+a,'Вижу что?'],
      творительный:['перед '+i,'Перед чем?'],предложный:[loc+' '+d,loc==='в'?'В чём?':'На чём?']
    }[answer];
    return {rule,answer,phrase,word:phrase.split(' ').at(-1),why:question+' «'+phrase+'» — '+answer+' падеж. Начальная форма «'+base+'», первое склонение.'};
  }
  const options=bank[rule].find(x=>x[0]===answer).slice(1);
  const phrase=options[index%options.length];
  const word=answer==='союз'?'и':phrase.split(' ')[0];
  return {rule,word,answer,phrase,why:reasons[rule][answer]};
}
function grammar(state,contrasts=[]){
  const g=course.goal(state,'grammar');
  const rule=g?.rule||contrasts.at(-1)?.rule||'number';
  const answers=g?.answers?.length?g.answers:P.lists[rule];
  const offset=(state.extra||[]).filter(x=>x.mode==='grammar'&&x.rule===rule).length;
  return Array.from({length:g?.limit||4},(_,i)=>({id:i+1,...pattern(rule,answers[i%answers.length],offset+Math.floor(i/answers.length))}));
}
function build(t,text){
  const words=P.norm(text).split(' ');
  if(!(' '+words.join(' ')+' ').includes(' '+P.norm(t.phrase)+' ')||words.filter(w=>w===P.norm(t.word)).length!==1)
    throw Error('Нужно одно точное сочетание «'+t.phrase+'».');
  return {...course.grammarTask(t.rule,text,t.word,t.answer,t.why),phrase:t.phrase};
}
const punctuation=[
  ['перечисление','Три однородных члена по схеме X, Y и Z','Между первыми двумя словами без союза ставим запятую. Перед одиночным «и» она не нужна.'],
  ['противопоставление','Однородные сказуемые с союзом но','Перед союзом «но» ставим запятую.'],
  ['удаление','Два однородных члена с одним союзом и без запятых','Одиночный «и» соединяет два однородных члена без запятой.'],
  ['союз а','Две части с союзом а','Перед «а» нужна запятая.'],
  ['действия','Три однородных сказуемых по схеме X, Y и Z','Между действиями без союза нужна запятая. Перед одиночным «и» её нет.']
];
function commas(state){
 const offset=(state.extra||[]).filter(t=>t.mode==='commas').length%2;
 return [offset?4:0,offset?3:1,2].map((index,i)=>({id:i+1,index,task:punctuation[index][1]}));
}
function simple(text){
 const words=P.norm(text).split(' ');
 if(words.some(w=>/^(?:котор[а-яё]+|потому|чтобы|пока|когда|хотя|если|словно|будто|поскольку|почему|что|как|где|куда|откуда)$/.test(w)))return false;
 if(!text.includes(','))return true;
 const after=text.toLowerCase().split(',').slice(1).map(x=>x.trim().split(' ')[0]);
 return !after.some(w=>/^(?:[а-яё]+(?:вш|ющ|ущ|ящ|ащ|енн|анн|янн)(?:ий|ая|ее|ое|ые|ие|ую|юю|ым|им|ых|их|ого|ему|ой)|увидев|взяв|подойдя|читая|закончив)$/.test(w));
}
function buildComma(slot,text){
 const words=P.norm(text).split(' '),n=(text.match(/,/g)||[]).length;
 const and=words.indexOf('и'),single=and>0&&and===words.lastIndexOf('и')&&and<words.length-1;
 const ok=[n===1&&single&&text.indexOf(',')<text.toLowerCase().indexOf(' и ')&&!text.includes(', и '),
 n===1&&text.includes(', но '),n===0&&single,n===1&&text.includes(', а ')];
 if(!ok[slot.index===4?0:slot.index]||!simple(text))throw Error('Не соответствует схеме «'+slot.task+'».');
 return {mode:'commas',rule:'comma',punctuation:true,text,word:words[0],why:punctuation[slot.index][2],wrong:slot.index===2?and:undefined};
}
module.exports={grammar,build,commas,buildComma,simple,pattern};
