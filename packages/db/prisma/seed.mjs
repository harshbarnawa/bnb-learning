import { PrismaClient } from '@prisma/client';
const db=new PrismaClient();
const curricula=[
 {slug:'todo',title:'Todo App',difficulty:'BASIC',accessTier:'FREE',phases:[{title:'Project setup',tasks:[['setup','Initialize React','Create a Vite React project and commit the starter files.'],['dependencies','Install dependencies','Install the packages and confirm the dev server runs.']]},{title:'Build task manager',tasks:[['component','Create task components','Build a form and list of tasks using React state.'],['toggle','Complete and delete tasks','Implement completion and deletion with immutable state updates.']]}]},
 {slug:'notes',title:'Notes App',difficulty:'BASIC',accessTier:'FREE',phases:[{title:'Project setup',tasks:[['setup','Initialize React','Create a Vite React project.']]},{title:'Build note editor',tasks:[['editor','Create note editor','Create a controlled text area and display character count.'],['storage','Persist notes','Store and restore notes using local storage.']]}]},
 {slug:'store',title:'E-commerce Platform',difficulty:'ADVANCED',accessTier:'PLUS',phases:[{title:'Store foundation',tasks:[['setup','Initialize workspace','Create the client and server workspace.'],['catalog','Build product API','Implement product listing with server-side validation.']]}]},
 {slug:'stream',title:'Streaming Platform',difficulty:'ADVANCED',accessTier:'PLUS',phases:[{title:'Streaming catalog',tasks:[['setup','Initialize workspace','Create a responsive catalog shell.'],['watchlist','Create watchlist','Implement saved watchlist persistence.']]}]},
 {slug:'chat',title:'Real-time Chat App',difficulty:'ADVANCED',accessTier:'PLUS',phases:[{title:'Messaging foundation',tasks:[['setup','Initialize workspace','Create a React client and Node server.'],['socket','Connect WebSockets','Implement authenticated message transport.']]}]}
];
try {
 await db.$transaction(async tx=>{
  const module=await tx.learningModule.upsert({where:{slug:'mern'},create:{slug:'mern',title:'MERN Stack'},update:{}});
  for(const c of curricula){
   const p=await tx.project.upsert({where:{slug:c.slug},create:{slug:c.slug,title:c.title,moduleId:module.id},update:{}});
   // Never overwrite published content or replace an administrator's latest version.
   if(p.latestVersionId)continue;
   const version=await tx.projectVersion.create({data:{projectId:p.id,number:1,state:'PUBLISHED',difficulty:c.difficulty,accessTier:c.accessTier,phases:{create:c.phases.map((phase,i)=>({title:phase.title,position:i+1,tasks:{create:phase.tasks.map(([logicalKey,title,instructions],j)=>({logicalKey,title,instructions,position:j+1,xp:50}))}}))}}});
   await tx.project.update({where:{id:p.id},data:{latestVersionId:version.id}});
  }
 });
 console.log('Starter catalog seeded. Existing published versions preserved.');
} finally {await db.$disconnect();}
