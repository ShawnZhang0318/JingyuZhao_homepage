export const publication = {
  title: 'BareBranches · 枯枝',
  edition: 'BAREBRANCHES   /   ARTIST’S BOOK',
  about: ['个人介绍待补充。', '本册收录摄影、空间与影像的概念样章，供翻阅与体验。'],
  cover: import.meta.env.BASE_URL + 'textures/cover.png',
  studio: import.meta.env.BASE_URL + 'models/studio.glb',
  binding: import.meta.env.BASE_URL + 'models/book.glb',
  contact: '联系方式待补充。',
};
export const chapters = [
  {id:'contents', title:'序与目录', en:'About & Contents', stamp:'FRONT MATTER', type:'index', lines:[]},
  {id:'river', title:'海河雪夜', en:'Snow on the Haihe', stamp:'FIELD STUDY', type:'circle', world:'river', lines:['雪落在夜里的河面。','沿着灯光，望向对岸。'], technique:'夜景空间习作', accent:'#374e59'},
  {id:'gallery', title:'星月之声', en:'A Measure of Moonlight', stamp:'EXHIBITION STUDY', type:'gallery', world:'gallery', lines:['以月亮的弧度和星体的轨迹，','构成一间可以步入的展厅。'], technique:'策展空间习作', accent:'#665744'},
  {id:'film', title:'胶片放映室', en:'Film & Video', stamp:'MOVING IMAGE', type:'arch', world:'film', lines:['把圆片插进观片器，','轻拨一下，看下一对影像。'], technique:'活动影像习作', accent:'#674337'},
  {id:'photo', title:'摄影手记', en:'Photographic Studies', stamp:'CONTACT PRINTS', type:'frames', world:'photo', lines:['植物在感光纸上留下轮廓，','光也成为影像的一部分。'], technique:'植物影像习作', accent:'#40544b'},
  {id:'contact', title:'联系', en:'Correspondence', stamp:'END MATTER', type:'branch', lines:['联系方式待补充。'], accent:'#595245'}
];
