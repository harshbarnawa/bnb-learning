import { PrismaClient } from '@prisma/client';
const db=new PrismaClient();
const curricula=[
 {slug:'todo',title:'Todo App',difficulty:'BASIC',accessTier:'FREE',phases:[{title:'Project setup',tasks:[['setup','Initialize React','1. Create a new folder for your Todo project.\n2. Run npm create vite@latest . -- --template react.\n3. Inspect package.json, src/App.jsx and index.html.\n4. Initialize Git, add the starter files and create your first commit.\nExpected result: a React starter project with a package.json and source files in version control.'],['dependencies','Install dependencies','1. Run npm install from the project folder.\n2. Run npm run dev and open the local URL printed in your terminal.\n3. Confirm the React page loads without console errors.\nExpected result: the project starts locally without missing dependencies.']]},{title:'Build task manager',tasks:[['component','Create task components','1. Create state for the task input and a list of task objects.\n2. Implement a controlled input and form submit handler.\n3. Reject empty tasks and render the list with stable IDs.\nExpected result: adding a non-empty task displays it immediately; an empty task is rejected.'],['toggle','Complete and delete tasks','1. Add a checkbox or button to toggle each task completed.\n2. Implement deletion using Array.filter and toggling using Array.map.\n3. Use different styling for completed tasks.\nExpected result: each task can be independently completed and removed without changing other tasks.']]}]},
 {slug:'notes',title:'Notes App',difficulty:'BASIC',accessTier:'FREE',phases:[{title:'Project setup',tasks:[['setup','Initialize React','1. Create a folder for Notes App.\n2. Run npm create vite@latest . -- --template react.\n3. Run npm install and npm run dev.\nExpected result: a running React project with the starter code committed to Git.']]},{title:'Build note editor',tasks:[['editor','Create note editor','1. Add a textarea controlled by React state.\n2. Display the current number of characters under the editor.\n3. Check empty, multiline, and long notes.\nExpected result: changes update the editor state and character count immediately.'],['storage','Persist notes','1. Save the note content to localStorage when it changes.\n2. Read the stored value when the component initializes.\n3. Refresh the browser and confirm the note is still present.\nExpected result: notes remain available after page refresh on the same browser.']]}]},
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
 await db.reward.upsert({where:{slug:'bnb-tshirt'},create:{slug:'bnb-tshirt',title:'BNB T-shirt',description:'Board N Byte merchandise. Inventory and sizing will be configured before publication.',kind:'MERCHANDISE'},update:{}});
 await db.reward.upsert({where:{slug:'plus-30-days'},create:{slug:'plus-30-days',title:'30-day Plus subscription',description:'Thirty days of Plus access after subscription entitlements are implemented.',kind:'SUBSCRIPTION'},update:{}});
 console.log('Starter catalog seeded. Existing published versions preserved.');
} finally {await db.$disconnect();}
