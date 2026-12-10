// These original concept studies can be replaced without editing the 3D engine.
function slidePairs(prefix,titles){
  const formats=['PP','PP','LP','PL','LL','PP','PL'];
  return titles.map((title,i)=>({title,format:formats[i],images:[0,1].map(side=>
    import.meta.env.BASE_URL + 'media/slides/'+prefix+'-'+String(2*i+side+1).padStart(2,'0')+'.jpg')}));
}
export const worldContent = {
  river: {
    views: ['堤岸', '桥畔'],
  },
  gallery: {
    works: [
      { title: '月相', medium: '黄铜、石膏 · 概念展品', label: 'LUNAR PHASE' },
      { title: '轨迹', medium: '拉丝金属、悬丝 · 概念展品', label: 'ORBIT STUDY' },
      { title: '星图', medium: '铜线、釉面珠 · 概念展品', label: 'CONSTELLATION' },
    ],
  },
  film: {
    heading:'Memories',
    model:import.meta.env.BASE_URL + 'models/projector.glb',
    reels:[
      {title:'沿途',src:import.meta.env.BASE_URL + 'media/reel-01.webm',pairs:slidePairs('field',['湖边','蓝窗','电车','灯下','海湾','街角','风起'])},
      {title:'植物暗房',src:import.meta.env.BASE_URL + 'media/reel-02.webm',pairs:slidePairs('botany',['印迹','舒展','叶脉','枝序','剪影','交叠','余光'])}
    ]
  },
  photo: {
    works: [
      { title: '蕨影', label: 'DRYOPTERIS', medium: '数字植物光印实验 · 概念样张', src: import.meta.env.BASE_URL + 'media/contact-01.jpg' },
      { title: '风草', label: 'GRAMINEAE', medium: '数字植物光印实验 · 概念样张', src: import.meta.env.BASE_URL + 'media/contact-02.jpg' },
      { title: '枝序', label: 'FOLIATION', medium: '数字植物光印实验 · 概念样张', src: import.meta.env.BASE_URL + 'media/contact-03.jpg' },
    ],
  },
};
