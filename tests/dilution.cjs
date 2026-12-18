// TEST ONLY. User-proposed arithmetic fixture, no clinical authorization.
// The simulated approval is only supplied to the local test harness.
const assert=require('node:assert/strict');
const D=require('../dilution.js');
const pending={
  medication:'ketamine',directive:'analgesia',route:'IV',minAge:1,maxAgeExclusive:18,
  stockAmount:100,suppliedMl:2,unit:'mg',stockMl:1,diluent:'normal saline',diluentMl:9,
  finalMl:10,finalConcentration:5,prepSyringe:{capacity:10,step:1},adminSyringe:{capacity:1,step:0.01},
  transfer:'Use an approved sterile syringe-to-syringe transfer method, such as an appropriate stopcock.',
  instructions:'Follow the applicable medical directive and BHP authorization.',
  patch:'Mandatory BHP patch and dosage verification before ketamine.',controlled:true,
  warnings:['TEST ONLY · No clinical authorization'],notes:'Test fixture only.',
  source:'Synthetic test document',section:'Test only',hospital:'TEST ONLY',version:'5.4',
  status:D.approval.pending,verifiedOn:null,approvalRef:null
};
const fixture={...pending,status:D.approval.verified,verifiedOn:'2024-01-01',approvalRef:'SIMULATION ONLY'};
const scope={hospital:'TEST ONLY',version:'5.4',recipes:[fixture]};
const cases=[[10,2.5,.05,.5],[12,3,.06,.6],[14,3.5,.07,.7],[16,4,.08,.8],[18,4.5,.09,.9],[20,5,.1,1]];
const input={weight:14,age:2,stock:50,unit:'mg',dose:3.5,perKg:.25,maximum:10,drawMl:.07,
  medication:'ketamine',directive:'analgesia',route:'IV',eligible:true};
function tests(){
  const check=(changes={},spec=fixture)=>{
    const ctx={...input,...changes};
    return D.assess(ctx.drawMl,ctx.drawMl,ctx,{...scope,recipes:[spec]});
  };
  for(const [weight,dose,drawMl,administerMl] of cases){
    const result=check({weight,dose,drawMl});
    const label=D.ketamineLabel({...input,weight,dose,drawMl});
    assert.equal(label.final,5);
    assert.equal(D.confirmedKetamineVolume(dose,50,false),null);
    assert.deepEqual(D.confirmedKetamineVolume(dose,50,true),{final:5,ml:administerMl});
    assert.equal(D.checkedDose({...input,weight,dose,drawMl}),dose);
    assert.equal(D.dilutedVolume(dose,50,5),administerMl);
    assert.deepEqual(D.fromLabelTotals(dose,50,50,10),{final:5,ml:administerMl});
    assert.equal(result.level,weight===20?'consider':'small');
    assert.deepEqual(result.plan,{dose,stock:50,drawMl,stockMl:1,diluentMl:9,preparedMl:10,total:50,final:5,administerMl,unit:'mg'});
  }
  for(const changes of [{age:0.99},{age:18},{age:null},{unit:'mcg'},{route:'IN'},
    {directive:'sedation'},{medication:'morphine'},{stock:25,drawMl:.14},{eligible:false},
    {weight:14.5,dose:3.6,drawMl:.0725},{maximum:3},{drawMl:.09}]){
    assert.equal(D.ketamineLabel({...input,...changes}),null);
  }
  for(const confirmation of [null,undefined,false,'true',1]){
    assert.equal(D.confirmedKetamineVolume(4.5,50,confirmation),null);
  }
  assert.equal(D.confirmedKetamineVolume(4.5,25,true),null);
  assert.equal(D.confirmedKetamineVolume(0,50,true),null);
  for(const bad of [NaN,Infinity,0,-1,50,100,null,undefined,'5']){
    assert.equal(D.dilutedVolume(3.5,50,bad),null);
  }
  for(const [mg,ml] of [[0,10],[50,0],[-5,10],[50,-10],[3,10],[50,1],[50,.5],[50,NaN],[Infinity,10]]){
    assert.equal(D.fromLabelTotals(3.5,50,mg,ml),null);
  }
  assert.deepEqual(D.fromLabelTotals(3.5,50,50,8),{final:6.25,ml:.56});
  assert.deepEqual(D.fromLabelTotals(3.5,50,3.5,1),{final:3.5,ml:1});
  assert.equal(D.fromLabelTotals(3.5,5,50,10),null);
  assert.equal(D.dilutedVolume(3.5,25,2.5),1.4);
  assert.equal(D.checkedDose({...input,weight:14.5,dose:3.6,drawMl:.0725}),null);
  assert.equal(D.checkedDose({...input,weight:50,dose:10,drawMl:.2}),10);
  assert.equal(D.checkedDose({...input,eligible:false}),null);
  assert.deepEqual(D.assess(.07,.07,input),{level:'small'},'empty production registry');
  for(const result of [D.assess(.07,.08,input,scope),D.assess(.06,.06,input,scope),
    D.assess(.07,.07,input,{...scope,recipes:[fixture,fixture]}),check({},pending)])assert.ok(!result.plan);
  // Even a mistakenly registered matching method cannot enable IN ketamine.
  const intranasal=check({route:'IN'},{...fixture,route:'IN'});
  assert.equal(intranasal.noDilution,true);
  assert.ok(!intranasal.plan);
  assert.equal(check().noDilution,undefined);
  for(const changes of [{age:null},{age:0.99},{age:18},{route:'IN'},{directive:'sedation'},
    {eligible:false},{medication:'morphine'},{dose:3.6},{stock:25,drawMl:.14},{unit:'g'},{maximum:3},
    {weight:14.5,dose:3.625,drawMl:.0725},{weight:22,dose:5.5,drawMl:.11}]){
    assert.ok(!check(changes).plan,JSON.stringify(changes));
  }
  for(const changes of [{hospital:'Other'},{version:'5.3'},{status:D.approval.pending},{status:D.approval.rejected},
    {status:'unknown'},{approvalRef:''},{source:''},{verifiedOn:'2024-02-31'},{verifiedOn:'2999-01-01'},
    {section:null},{finalMl:9},{finalConcentration:4},{prepSyringe:{capacity:9,step:1}},
    {adminSyringe:{capacity:1,step:.25}},{stockMl:0},{suppliedMl:0},{diluentMl:-1},{unit:'mcg'}]){
    assert.deepEqual(check({},{...fixture,...changes}),{level:'small'},JSON.stringify(changes));
  }
  for(const bad of [undefined,null,-1,0,NaN,Infinity,'14']){
    assert.equal(D.level(bad),'invalid');
    assert.equal(D.concentration(1,bad),null);
    assert.equal(D.concentration(bad,1),null);
    assert.equal(D.weightDose(bad,.25,10),null);
    assert.equal(D.calculate({...input,weight:bad},fixture),null);
    assert.equal(D.calculate({...input,stock:bad},fixture),null);
  }
  assert.equal(D.convert(1,'mg','mcg'),1000);
  assert.equal(D.convert(25,'mcg','mg'),.025);
  assert.equal(D.convert(1,'g','mg'),null);
  assert.equal(check({unit:'mcg',dose:3500,perKg:250,stock:50000,maximum:10000}).plan.final,5000);
  for(const [ml,level] of [[.000001,'small'],[.099999,'small'],[.1,'consider'],[.199999,'consider'],[.2,'standard'],[1,'standard']])assert.equal(D.level(ml),level);
  assert.equal(check({},{...fixture,thresholds:{smallBelow:.05,considerBelow:.1}}).level,'consider');
  assert.equal(D.weightDose(60,.25,10),10);
  const capped={weight:60,dose:10,drawMl:.2};
  assert.deepEqual(check(capped,{...fixture,required:true}),{level:'required'});
  assert.equal(D.graduationPlaces(.01),2);
  assert.equal(D.graduationPlaces(.0000001),null);
  assert.equal(D.graduationPlaces(0),null);
  const larger={...fixture,adminSyringe:{capacity:3,step:.1}};
  assert.deepEqual(check(capped,larger),{level:'standard'});
  assert.equal(check(capped,{...larger,required:true}).plan.administerMl,2);
  assert.equal(D.calculate({...input,maximum:100,weight:240,dose:60,drawMl:1.2},
    {...fixture,adminSyringe:{capacity:20,step:.1}}),null,'cannot exceed preparation volume');
  assert.equal(D.assess(.1,.09,null).level,'invalid');
  console.log('PASS dilution math, six weights, precision, units, limits, thresholds, capacity and approval gates');
}
if(require.main===module)tests();
module.exports={scope,cases};
