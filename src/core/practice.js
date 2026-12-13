'use strict';
// Встроенный банк отделён от загружаемого content.json старых клиентов.
(function(root) {
  const days = [1,3,7,14,30];
  const labels = {
    razdel:'Разделительные Ъ и Ь',prist:'Приставки и предлоги',zhishi:'Сочетания с шипящими',
    ship:'Ь после шипящих',capital:'Заглавные буквы',comma:'Запятые',
    double:'Удвоенные согласные', bezud:'Безударные гласные', slovar:'Словарные слова',
    parn:'Парные согласные', neproiz:'Непроизносимые согласные', check:'Самопроверка',
    case:'Падежи', syntax:'Основа предложения', verb:'Окончания глаголов',
    sound:'Буквы и звуки', sense:'Смысл слова', homogeneous:'Однородные члены',
    gender:'Род', number:'Число', declension:'Склонение', conjugation:'Спряжение',
    part:'Части речи', stress:'Ударение', root:'Корень слова', ending:'Падежные окончания'
  };
  const dictations = [
    ['double','Путешественники заметили маяк','путешественники','В слове «путешественники» две буквы н.'],
    ['bezud','В лесу раздавались голоса','раздавались','Сравни с формой «разда́ть».'],
    ['check','Мяч упал на траву','траву','Проверь начало слова. Траву — тра́вы.'],
    ['slovar','На столе лежал карандаш','карандаш','Запомни две первые гласные а.'],
    ['parn','У реки рос дуб','дуб','Дубы — слышим б.'],
    ['neproiz','Кот спустился по лестнице','лестнице','Запомни сочетание стн в слове «лестница».'],
    ['double','Приехали наши родственники','родственники','Родственный — родственник. Сохраняем две н.'],
    ['bezud','На стене висела карта','стене','Стены — под ударением е.'],
    ['double','Перед нами длинная дорога','длинная','Длина и суффикс н дают две н.'],
    ['slovar','Откройте тетрадь в клетку','тетрадь','Первую е запоминаем, букву д проверяем словом «тетради».'],
    ['parn','На снегу остался след','след','Следы — слышим д.'],
    ['neproiz','За окном светило солнце','солнце','Солнышко — слышим л.'],
    ['double','Во дворе играла группа ребят','группа','Запомни две п.'],
    ['bezud','Вдали темнели поля','поля','Поле — под ударением о.'],
    ['double','Именинник открыл подарок','именинник','Именины — именинник. На стыке появляются две н.'],
    ['check','Под кустом сидел заяц','кустом','Сверь каждую букву по порядку.'],
    ['double','По аллее бежал щенок','аллее','Аллея пишется с двумя л.'],
    ['ending','У пристани качались лодки','пристани','Пристань — третье склонение. У чего? У пристани.'],
    ['verb','Кот тихо дышит во сне','дышит','Дышать — исключение второго спряжения.'],
    ['parn','Робот осмотрел старый мост','мост','Мосты — слышим т.'],
    ['bezud','На горе зажглись огни','горе','Го́ры — под ударением о.'],
    ['slovar','За поворотом показалась станция','станция','Запомни букву а и сочетание ци.'],
    ['neproiz','Мы исследовали окрестности озера','окрестности','Окрестность — окрест, на конце слышим т.'],
    ['double','У берега стояла деревянная башня','деревянная','Деревянный — исключение с двумя н.'],
    ['check','Робот аккуратно сложил инструменты','инструменты','Проверь сочетание стр.'],
    ['bezud','Мы нашли следы зверька','следы','След — проверка для первой е.'],
    ['ending','Мы шли по узкой дорожке','дорожке','Дорожка — первое склонение. По чему? По дорожке.'],
    ['parn','Под кустом вырос гриб','гриб','Грибы — слышим б.'],
    ['double','По шоссе мчался грузовик','шоссе','В слове шоссе две с.'],
    ['slovar','Шофёр открыл капот машины','шофёр','Первую о нужно запомнить.'],
    ['neproiz','В саду рос чудесный цветок','чудесный','Чудесен — между с и н нет буквы т.'],
    ['verb','Спутники движутся по орбите','движутся','Что делают? В конце вопроса нет мягкого знака.'],
    ['bezud','На скале лежал тёплый камень','скале','Ска́лы — под ударением а.'],
    ['double','Расстояние до лагеря уменьшилось','расстояние','В начале слова расстояние две с.'],
    ['parn','За рекой виднелся старый сад','сад','Сады — слышим д.'],
    ['slovar','В каюте работал компьютер','компьютер','Запомни о в начале и разделительный ь перед ю.'],
    ['ending','Север мечтал о дальнем море','дальнем','О каком море? О дальнем.'],
    ['check','Под мостом проплыла рыба','проплыла','Прочитай слово по частям. Про-плы-ла.'],
    ['neproiz','Поздний гость постучал в дверь','поздний','Опоздать — слышим д.'],
    ['bezud','За рекой зеленели леса','леса','Лес — под ударением е.']
  ].map(([rule,text,word,why])=>({rule,text,word,why}));
  const cases = ['именительный','родительный','дательный','винительный','творительный','предложный'];
  const lists = {case:cases,gender:['мужской','женский','средний'],
    number:['единственное','множественное'],declension:['первое','второе','третье'],
    conjugation:['первое','второе'],part:['существительное','прилагательное','глагол','местоимение','наречие','предлог','союз']};
  function puzzle([rule,text,ask,answer,why,options]){
    const task={rule,text,ask,answer,why,mode:'grammar'};
    if(options || lists[rule]) task.options=options || lists[rule];
    else if(!text.includes('_')){
      task.options=text.match(/[А-Яа-яЁё-]+/g);
      if(rule==='syntax'){
        task.fields=['Подлежащее','Сказуемое'];
        task.ask='Выбери главные члены предложения.';
      }
      if(rule==='homogeneous'){
        task.fields=['Первое слово','Второе слово'];
      }
      task.ask=task.ask.replace('Выпиши','Выбери');
    }
    return task;
  }
  const puzzles = [
    ['case','Кот шёл по тропинке.','Определи падеж слова «тропинке».','дательный','По чему? По тропинке.'],
    ['syntax','За холмом блеснула узкая река.','Запиши подлежащее и сказуемое через пробел.','река блеснула','Что? Река. Что сделала? Блеснула.'],
    ['verb','Робот стро_т мост.','Впиши глагол целиком.','строит','Строить — второе спряжение, окончание -ит.'],
    ['sense','Он решил пос_деть. От волнения можно пос_деть.','Сначала запиши слово со значением «сесть ненадолго», потом — «стать седым».','посидеть поседеть','Сидя — посидеть. Сед — поседеть.'],
    ['sound','Яма, мост, конь.','В каком слове поровну букв и звуков?','мост','В начале слова я даёт два звука, ь звука не даёт.'],
    ['homogeneous','Кот открыл окно и выглянул наружу.','Выпиши оба сказуемых по порядку.','открыл выглянул','Оба глагола называют действия кота.'],
    ['case','На тропинке видны следы.','Определи падеж слова «тропинке».','предложный','На чём? На тропинке.'],
    ['syntax','По тёмному небу плыли облака.','Запиши подлежащее и сказуемое через пробел.','облака плыли','Что? Облака. Что делали? Плыли.'],
    ['verb','Мальчики кле_т конверты.','Впиши глагол целиком.','клеят','Клеить — второе спряжение, окончание -ят.'],
    ['sense','Лиса, лисёнок, лист, лисий.','Какое слово не родственно остальным?','лист','Лист не связан по смыслу с лисой.'],
    ['sound','Ёж, ель, день.','В каком слове поровну букв и звуков?','ель','В начале е даёт два звука, а ь звука не даёт.'],
    ['homogeneous','На полке стояли книги и альбомы.','Выпиши однородные подлежащие по порядку.','книги альбомы','Что стояло? Книги и альбомы.'],
    ['double','Расстояние, шоссе, аллея, галерея.','Выпиши слово без удвоенной согласной.','галерея','В слове «галерея» одна л.'],
    ['bezud','Прим_рять друзей. Прим_рять пальто.','Выпиши оба глагола по порядку.','примирять примерять','Мир — примирять. Мерка — примерять.'],
    ['case','Мы подошли к опушке.','Определи падеж слова «опушке».','дательный','К чему? К опушке.'],
    ['verb','Ветер гон_т тучи.','Впиши глагол целиком.','гонит','Гнать — глагол-исключение второго спряжения.'],
    ['gender','Тонкая нить блестела.','Какого рода слово «нить»?','женский','Она, моя нить.'],
    ['part','Вдалеке сверкнул огонёк.','Какая часть речи «вдалеке»?','наречие','Где? Вдалеке. Слово не изменяется.'],
    ['stress','Звонит','Как произносится слово?','звони́т','Ударение падает на и.',['зво́нит','звони́т']],
    ['case','Полоска света легла на стену.','Какой падеж у слова «стену»?','винительный','Легла на что? На стену.'],
    ['declension','Сквозь туман видна пристань.','Какое склонение у слова «пристань»?','третье','Женский род, нулевое окончание, мягкий знак на конце.'],
    ['number','На песке остались следы.','В каком числе стоит слово «следы»?','множественное','Один след, много следов.'],
    ['conjugation','Мотор гудит.','Определи спряжение глагола «гудит».','второе','Ударное окончание -ит. Они гудят.'],
    ['root','Подводный','Выбери корень слова.','вод','Вода, водный, подводный.',['под','вод','подвод','водн']],
    ['ending','Лодка подошла к пристан_.','Напиши последнее слово целиком.','пристани','Пристань — третье склонение, в дательном падеже пишем и.'],
    ['syntax','По склону скатилась снежная глыба.','','глыба скатилась','Что? Глыба. Что сделала? Скатилась.'],
    ['case','Над долиной кружил орёл.','Определи падеж слова «долиной».','творительный','Над чем? Над долиной.'],
    ['gender','Кофе остыл.','Какого рода слово «кофе» в этом предложении?','мужской','Подсказка в форме глагола «остыл».'],
    ['stress','Торты','Как произносится слово?','то́рты','Торт, то́рты.',['то́рты','торты́']],
    ['part','Они вернулись домой.','Какая часть речи «они»?','местоимение','Указывает на людей, не называя их.'],
    ['declension','На поляне стоит палатка.','Какое склонение у слова «палатка»?','первое','Женский род, окончание -а.'],
    ['conjugation','Птицы летят к югу.','Определи спряжение глагола «летят».','второе','Ударное окончание -ят.'],
    ['homogeneous','Ветер свистел и завывал в трубе.','Выбери сказуемые по порядку.','свистел завывал','Оба слова обозначают действия ветра.'],
    ['number','Поезд остановился у станции.','В каком числе здесь слово «станции»?','единственное','У одной станции. Это родительный падеж.'],
    ['sound','Юла, соль, шар.','В каком слове звуков больше, чем букв?','юла','В начале слова ю обозначает два звука.'],
    ['ending','Вдали показались огни деревн_.','Напиши последнее слово целиком в единственном числе.','деревни','Огни чего? Деревни.'],
    ['case','Из тумана вынырнула лодка.','Определи падеж слова «лодка».','именительный','Лодка — подлежащее.'],
    ['root','Лесник','Выбери корень слова.','лес','Лес, лесной, лесник.',['лесн','ник','лес']],
    ['part','Мы остановились возле реки.','Какая часть речи «возле»?','предлог','Связывает слово «реки» с глаголом.'],
    ['stress','Алфавит','Выбери верное ударение.','алфави́т','Ударение на последнем слоге.',['а́лфавит','алфа́вит','алфави́т']],
    ['gender','За облаками скрылось солнце.','Определи род слова «солнце».','средний','Оно, моё солнце.'],
    ['case','У робота погас фонарь.','Определи падеж слова «робота».','родительный','У кого? У робота.'],
    ['verb','Дети уч_тся плавать.','Напиши глагол с пропуском целиком.','учатся','Они учат, учатся. Второе спряжение.'],
    ['declension','Ветер качал ветки.','Какое склонение у слова «ветер»?','второе','Мужской род, нулевое окончание.'],
    ['sense','Гора, горный, гореть, пригорок.','Какое слово не родственно остальным?','гореть','Гореть связано с огнём.'],
    ['conjugation','Волны несут лодку.','Определи спряжение глагола «несут».','первое','Ударное окончание -ут.'],
    ['number','На берегу растут сосны.','В каком числе стоит слово «сосны»?','множественное','Сосны растут. Деревьев несколько.'],
    ['syntax','Ночью над лесом вспыхнула молния.','','молния вспыхнула','Молния — подлежащее, вспыхнула — сказуемое.'],
    ['root','Заморский','Выбери корень слова.','мор','Море, моряк, заморский.',['замор','мор','морск']],
    ['part','Река разлилась и затопила луг.','Какая часть речи «и»?','союз','Соединяет однородные сказуемые.'],
    ['stress','Красивее','Выбери верное ударение.','краси́вее','Сохраняем ударение слова краси́вый.',['краси́вее','красиве́е']],
    ['ending','Мы плыли по глубок_ озеру.','Напиши прилагательное целиком.','глубокому','По какому озеру? По глубокому.'],
    ['case','В старом замке тихо.','Какой падеж у слова «замке»?','предложный','В чём? В замке.'],
    ['gender','Вдали показался корабль.','Какого рода слово «корабль»?','мужской','Он, мой корабль.'],
    ['sound','Ёлка, конь, мост.','Где букв больше, чем звуков?','конь','Мягкий знак звука не обозначает.'],
    ['conjugation','Механик читает инструкцию.','Определи спряжение глагола «читает».','первое','Читать — глагол первого спряжения. Они читают.'],
    ['part','Космонавт заметил яркую точку.','Какая часть речи «яркую»?','прилагательное','Точку какую? Яркую.'],
    ['declension','Море шумело до утра.','Какое склонение у слова «море»?','второе','Средний род, окончание -е.'],
    ['homogeneous','Робот взял фонарь и компас.','Выбери однородные дополнения по порядку.','фонарь компас','Взял что? Фонарь и компас.'],
    ['number','Двери лаборатории открылись.','В каком числе стоит слово «двери»?','множественное','Что сделали? Открылись.']
  ].map(puzzle);
  const norm = x=>String(x).normalize('NFC').toLowerCase().replace(/ё/g,'е').replace(/[.,!?;:«»"\s]+/g,' ').trim();
  const tokens = x=>norm(x).split(' ').filter(Boolean);
  // Минимальное выравнивание слов: пропуск не сдвигает все следующие оценки.
  function diff(expected,actual) {
    const a=tokens(expected), b=tokens(actual);
    const d=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i+j));
    for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)
      d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]));
    let i=a.length,j=b.length;
    const errors=[];
    while(i||j){
      if(i&&j&&a[i-1]===b[j-1]){i--;j--;continue;}
      if(i&&j&&d[i][j]===d[i-1][j-1]+1) errors.push({index:--i,got:b[--j]});
      else if(i&&d[i][j]===d[i-1][j]+1) errors.push({index:--i,got:''});
      else errors.push({index:i,extra:true,got:b[--j]});
    }
    return errors.reverse();
  }
  function ensure(profile){
    return profile.practice ||= {words:[],history:[],round:0,grammar:0};
  }
  function add(state,word,rule='check',source='parent'){
    word=String(word).trim().toLowerCase();
    if(!/^[а-яё]{2,35}(-[а-яё]{1,25})?$/.test(word)||!Object.hasOwn(labels,rule))throw Error('Введите одно русское слово без пробелов.');
    const existing=state.words.find(w=>norm(w.word)===norm(word));
    if(existing)return existing;
    const item={word,rule,source,box:0,due:0,last:0};
    state.words.push(item);
    return item;
  }
  function key(text){return text.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]+/g,' ').trim();}
  // Сравниваем позиции запятых между словами независимо от написания букв.
  function marks(text){
    const positions=[];
    let index=0;
    for(const x of text.match(/[^.,!?;:«»"\s]+|,/g)||[]){
      if(x===',')positions.push(index);else index++;
    }
    return positions.join('/');
  }
  function check(task,value){
    const answer=task.answer||task.text;
    const errors=diff(answer,value);
    const comma=!task.punctuation||tokens(value).length!==tokens(answer).length?null:marks(answer)===marks(value);
    return {errors,comma,ok:!errors.length&&comma!==false};
  }
  const writingMode=mode=>mode==='audio'||mode==='visual';
  const service=new Set('а но и или да ни не бы же ли то на по за от до из под над для без при во со об ко как что чтобы у в к с о'.split(' '));
  function usableWord(word){return word&&word.length>=2&&!service.has(norm(word));}
  // Conservative: a known different word, not a one- or two-letter spelling slip.
  const vocabulary=new Set(tokens([...dictations,...puzzles].map(t=>t.text).join(' ')+
    ' удалённую далёкую близкую большую маленькую красивую далёкий удалённый далёкая удалённая книгу тетрадь кошку собаку кот собака лес парк школу дом школу реку озеро утром вечером вчера завтра быстро медленно'));
  function replacement(word,e){
    if(!word||!e.got||e.extra||!vocabulary.has(e.got))return false;
    let d=Array.from({length:e.got.length+1},(_,i)=>i);
    for(const c of word){
      const row=[d[0]+1];
      for(let j=0;j<e.got.length;j++)row.push(Math.min(d[j]+Number(c!==e.got[j]),d[j+1]+1,row[j]+1));
      d=row;
    }
    return d.at(-1)>=3;
  }
  function coverage(text,errors){
    const total=tokens(text).length;
    const omitted=errors.filter(e=>!e.extra&&!e.got).map(e=>e.index);
    const extra=errors.filter(e=>e.extra).length;
    const written=total-omitted.length;
    const correct=written-errors.filter(e=>e.got&&!e.extra).length;
    const expected=tokens(text);
    const substitutions=errors.filter(e=>replacement(expected[e.index],e)).map(e=>e.index);
    const assessed=written-substitutions.length;
    const missingLetters=errors.filter(e=>{
      if(e.extra||!e.got)return false;
      const word=expected[e.index];
      return word.length===e.got.length+1&&[...word].some((_,i)=>word.slice(0,i)+word.slice(i+1)===e.got);
    }).length;
    const fragment=omitted.some((v,i)=>i&&v===omitted[i-1]+1);
    return {total,written,assessed,substitutions,correct,missingLetters,extra,omitted,fragment,complete:written===total&&!extra};
  }
  function scores(task,attempts){
    const all=attempts.map(a=>check(task,a));
    const writing=writingMode(task.mode)||(!task.mode&&!task.answer);
    const counts=writing?all.map(x=>coverage(task.text,x.errors)):[];
    return {coverage:counts[0],lastCoverage:counts.at(-1),stage:all.findIndex(x=>x.ok),finalOK:all.at(-1).ok,
      spelling:writing?counts.findIndex(c=>c.assessed>0&&c.assessed===c.correct):all.findIndex(x=>!x.errors.length),errors:all[0].errors,
      punctuation:task.punctuation?{first:all[0].comma,final:all.at(-1).comma,stage:all.findIndex(x=>x.comma===true)}:undefined};
  }
  const commaBank=[
    ['В рюкзаке лежали компас, карандаш и карта','карандаш','slovar'],
    ['Путешественники устали, но продолжили путь','путешественники','double'],
    ['Ветер стих, и выглянуло солнце','солнце','neproiz'],
    ['Ребята, берегите лес','ребята','slovar'],
    ['Мама купила яблоки, груши и морковь','морковь','slovar'],
    ['Щенок замер, прислушался и побежал домой','щенок','check'],
    ['В субботу шёл дождь, а сегодня ясно','субботу','slovar'],
    ['Поезд остановился, и пассажиры вышли','пассажиры','double'],
    ['Под берёзой выросли грибы, но мы прошли мимо','берёзой','slovar'],
    ['Друзья, приходите на праздник','праздник','neproiz'],
    ['Дети пьют чай, а взрослые варят кашу','пьют','razdel'],
    ['Утром раздавались голоса, смех и музыка','раздавались','bezud']
  ].map(([text,word,rule])=>({text,word,rule}));
  function commaTask(fresh){
    const ready=commaBank.find(fresh);
    if(ready)return ready;
    const starts=['Скоро','Утром','Вчера','К вечеру','В полдень','Вечером','Потом','Внезапно','Ночью','Наконец','На рассвете','Перед обедом'];
    const events=['поднялся ветер','пошёл дождь','началась гроза','набежали тучи','испортилась погода','ударил гром','начался ливень','сверкнула молния','налетел ураган','хлынул дождь'];
    const ends=['мы закрыли окна','ребята вернулись домой','туристы укрылись под навесом','прохожие заспешили домой','птицы притихли','дети спрятались в доме','мы отложили прогулку','на улице стало пусто'];
    for(let i=0;i<starts.length*events.length*ends.length;i++){
      const first=starts[i%starts.length],event=events[(i+Math.floor(i/starts.length))%events.length];
      const end=ends[(i+Math.floor(i/(starts.length*events.length)))%ends.length];
      const text=first+' '+event+', и '+end;
      if(fresh({text}))return {text,word:event.split(' ').at(-1),rule:'check',why:'Запятая разделяет части предложения с разными грамматическими основами.'};
    }
  }
  function plan(state,now=Date.now(),seen={}){
    const used=new Set([...Object.keys(seen),...(state.used||[]),...state.history.filter(x=>x.mode!=='edit').map(x=>key(x.text))]);
    const fresh=t=>!used.has(key(t.text))&&t.text.split(/[.!?…]+/).every(part=>!key(part)||!used.has(key(part)));
    const count=state.round,round=count;
    const punctuation=(count%20<10?[1,4,8]:[1,5,8]).includes(count%10);
    const fits=text=>{
      const n=text.split(' ').length;
      return round%2?n>=3&&n<=8:punctuation?n>=5&&n<=12:n>=4&&n<=9;
    };
    const extra=(state.extra||[]).filter(t=>!t.mode&&!t.excluded&&fits(t.text)&&t.text.includes(',')===punctuation);


    const due=state.words.filter(w=>w.due<=now).sort((a,b)=>a.due-b.due||a.last-b.last);
    const focus=state.focus?.until>round?state.focus.rule:null;
    const choose=(bank,idx)=> {
      const history=state.history.filter(h=>h.mode!=='edit');
      if(!bank.length)return;
      const ordered=bank.slice(idx%bank.length).concat(bank.slice(0,idx%bank.length));
      const pool=ordered.filter(fresh);
      // Оставляем половину проб для общего охвата, в остальных меняем контекст слабой темы.
      if(idx%2===0){
        const weak=history.slice(-40).reverse().find(h=>(h.spelling??h.stage)!==0 &&
          pool.some(t=>t.rule===h.rule && t.text!==h.text));
        const preferred=pool.find(t=>t.rule===focus)||pool.find(t=>t.rule===weak?.rule);
        if(preferred)return preferred;
      }
      return pool[0];
    };
    let task;
    if(!punctuation&&round%3!==2)for(const w of due){
      const sample=dictations.find(t=>norm(t.word)===norm(w.word));
      const text=[w.phrase,...extra.concat(dictations).filter(t=>norm(t.word)===norm(w.word)).map(t=>t.text),w.word]
        .find(t=>t&&(fits(t)||t===w.word)&&!t.includes(',')&&fresh({text:t}));
      if(text){
        task={text,word:w.word,rule:w.rule,why:sample?.why||'Запомни написание слова.',review:true};
        break;
      }
    }
    if(punctuation){
      task=due.map(w=>w.phrase&&fits(w.phrase)&&w.phrase.includes(',')&&fresh({text:w.phrase})?
        {text:w.phrase,word:w.word,rule:w.rule,review:true}:extra.concat(commaBank).find(t=>t.word===w.word&&fresh(t))).find(Boolean)
        ||extra.find(t=>fresh(t)&&t.rule===focus)||extra.find(fresh)||commaTask(fresh);
    }
    task ||= extra.find(t=>fresh(t)&&(!focus||focus===t.rule)) || choose(dictations.concat(extra),round);
    if(!task){
      const names=['Художник','Почтальон','Турист','Учитель','Садовник','Путешественник','Мальчик','Школьник'];
      const places=['у реки','за домом','на поляне','у моста','за холмом','на берегу','у дороги','возле башни'];
      const verbs=['заметил','нашёл','увидел','обнаружил'];
      const nouns=['карандаш','пенал','рюкзак','велосипед','компас'];
      for(let i=0;i<names.length*places.length*verbs.length*nouns.length;i++){
        const name=names[i%8],verb=verbs[(i+Math.floor(i/64))%4],place=places[(i+Math.floor(i/8))%8],word=nouns[(i+Math.floor(i/256))%5];
        const text=(i%2?[name,place,verb,word]:[name,verb,place,word]).join(' ');
        if(fresh({text})){task={text,word,rule:'slovar',why:'Запомни написание слова «'+word+'».'};break;}
      }
    }

    if(task)used.add(key(task.text));
    let grammar=choose(puzzles,state.grammar);
    if(!grammar){
      search:for(const place of ['В лесу','На поляне','За рекой','У озера','На опушке','Возле ручья','На холме','За скалой'])
        for(const verb of ['притаился','показался','появился','остановился','спрятался','задержался'])
          for(const noun of ['лисёнок','волк','медведь','барсук','путешественник','кот','заяц','щенок']){
            const text=[place,verb,noun].join(' ')+'.';
            if(fresh({text})){
              grammar=puzzle(['syntax',text,'',noun+' '+verb,'Кто? '+noun+'. Что сделал? '+verb+'.']);
              break search;
            }
          }
    }
    return [task&&{why:'Сверь написание с образцом.',...task,punctuation:task.text.includes(','),mode:round%2?'visual':'audio'},grammar].filter(Boolean);
  }
  function repair(state){
    if(!state||state.repair047)return false;
    const skip=new Set(),keep=new Set();
    for(const h of state.history.filter(h=>writingMode(h.mode))){
      if(!h.attempts?.length)continue;
      const m=scores(h,h.attempts);
      h.coverage=m.coverage;h.lastCoverage=m.lastCoverage;h.spelling=m.spelling;
      for(const a of h.attempts)for(const e of diff(h.text,a)){
        if(!e.extra)(e.got?keep:skip).add(tokens(h.text)[e.index]);
      }
    }
    state.words=state.words.filter(w=>w.source!=='dictation'||(usableWord(w.word)&&(!skip.has(norm(w.word))||keep.has(norm(w.word)))));
    state.repair047=true;
    return true;
  }
  function record(state,task,attempts,mode,now,meta){
    const answer=task.answer||task.text;
    const checks=attempts.map(a=>diff(answer,a));
    const {stage,finalOK,spelling,punctuation,coverage,lastCoverage}=scores(task,attempts);
    const info={...meta,coverage,lastCoverage,spelling,punctuation,target:task.word,expected:task.answer,at:now,text:task.text,mode,choice:!!task.options,rule:task.rule,attempts,stage,finalOK,errors:checks[0]};
    if(task.mode==='grammar')state.grammar++;
    else if(mode==='commas')state.commaRound=(state.commaRound||0)+1;
    else {
      state.round++;
      const words=task.text.toLowerCase().replaceAll(',','').split(' ');
      const target=words.findIndex(w=>norm(w)===norm(task.word));
      const missed=[checks[0],checks.at(-1)].some(list=>list.some(e=>!e.extra&&e.index===target));
      let w=state.words.find(x=>norm(x.word)===norm(task.word));
      if(!coverage.substitutions.includes(target)&&!w&&missed&&usableWord(task.word)&&checks.some(list=>list.some(e=>!e.extra&&e.index===target&&e.got)))w=add(state,task.word,task.rule,'dictation');
      if(w&&!coverage.substitutions.includes(target)&&!coverage.omitted.includes(target)){
        info.gap=w.last?now-w.last:null;
        w.last=now;
        w.box=missed?0:Math.min(days.length,w.box+1);
        w.due=now+(w.box?days[w.box-1]*86400000:0);
      }
      for(const e of checks[0]){
        if(coverage.substitutions.includes(e.index)||e.extra||!e.got||e.index===target||!usableWord(words[e.index]))continue;
        const other=add(state,words[e.index],'check','dictation');
        Object.assign(other,{box:0,due:0,last:now});
      }
    }
    (state.used||=[]).push(key(task.text));
    state.history=state.history.concat(info).slice(-600);
    return info;
  }
  const cycle=['commas','writing','edit','grammar','commas','edit','writing','commas','grammar','edit'];
  function slot(state){
    const i=state.mix||0;
    return cycle[(i%10+Math.floor(i/10)*3)%10];
  }
  const punctuationBank=[
    ['На столе лежали карандаши, тетради и книги','Перечисляем предметы. Перед одиночным «и» запятая не нужна.'],
    ['Мальчик открыл дверь и вошёл в комнату','Два действия одного мальчика соединены одиночным «и».',3],
    ['Кот замер, прислушался и прыгнул','Запятая разделяет первые два действия без союза.'],
    ['Солнце село, и на улице зажглись фонари','Две основы — солнце село и фонари зажглись.'],
    ['Дети собрали листья и сделали гербарий','У двух действий одно подлежащее и одиночный союз «и».',3],
    ['Миша, передай мне книгу','Обращение отделяем запятой.'],
    ['За окном шумел дождь, но в доме было тихо','Перед «но» нужна запятая.'],
    ['Зимой и летом здесь много птиц','Перед одиночным «и» запятая не нужна.',1],
    ['На полке стояли чашки, тарелки, блюдца и стаканы','Между предметами без союза ставим запятые.'],
    ['Лодка качнулась, а весло упало в воду','Перед «а» нужна запятая.'],
    ['Поезд медленно тронулся и набрал скорость','У поезда два действия с одиночным «и».',3],
    ['Посмотри, Серёжа, на эти следы','Обращение в середине отделяем с двух сторон.']
  ];
  function punctuationTask(state,seen={}){
    const used=new Set([...(state.used||[]),...Object.keys(seen)]);
    const fresh=t=>!used.has(key(t.text));
    const make=([text,why,wrong])=>({text,why,wrong,mode:'commas',rule:'comma',punctuation:true});
    for(const row of punctuationBank)if(fresh({text:row[0]}))return make(row);
    const names=['Даша','Игорь','Саша','Аня','Коля','Вера','Петя','Оля','Ира','Миша','Юля','Ваня'];
    const actions=['покажи нам рисунок','принеси чистую воду','открой окно','проверь ответ','закрой дверь','прочитай нам сказку','позови друзей','посмотри на часы','помоги мне с книгами','подожди меня у школы','поставь чайник','возьми с собой зонт'];
    const nouns=['Книги','Цветы','Карандаши','Тетради','Игрушки','Краски','Кисточки','Открытки'];
    const other=['блокноты','альбомы','фотографии','конверты','ручки','линейки','закладки','письма'];
    const places=['на столе','в коробке','на полке','в шкафу','в рюкзаке','на витрине','в корзине','в пакете'];
    const kind=(state.commaRound||0)%3;
    for(let i=0;i<512;i++){
      const list=nouns[i%8]+' и '+other[(i+Math.floor(i/8))%8]+' лежали '+places[(i+Math.floor(i/64))%8];
      const call=names[i%12]+', '+actions[(i+Math.floor(i/12))%12];
      if(kind===0&&fresh({text:list}))return make([list,'Одиночный союз «и» соединяет два предмета без запятой.',1]);
      if(kind===1&&fresh({text:call}))return make([call,'Запятая отделяет обращение.']);
    }
    const fallback=commaTask(fresh);
    if(fallback)return make([fallback.text,fallback.why||'Сравни расположение запятых с образцом.']);
  }
  function rescore(state){
    const changed=new Set(),other=new Set();
    for(const h of state.history){
      if(!writingMode(h.mode)||!h.attempts?.length)continue;
      const m=scores(h,h.attempts);
      Object.assign(h,{coverage:m.coverage,lastCoverage:m.lastCoverage,spelling:m.spelling});
      for(const e of h.errors||[])if(e.got&&!e.extra)
        (m.coverage.substitutions.includes(e.index)?changed:other).add(tokens(h.text)[e.index]);
    }
    state.words=(state.words||[]).filter(w=>w.source!=='dictation'||!changed.has(norm(w.word))||other.has(norm(w.word))||w.phrase||w.box>1);
  }
  const api={rescore,lists,slot,cycle,punctuationTask,usableWord,repair,scores,check,commaBank,labels,days,dictations,puzzles,ensure,add,plan,record,diff,norm};
  if(typeof module!=='undefined')module.exports=api;
  else root.Practice=api;
})(globalThis);
