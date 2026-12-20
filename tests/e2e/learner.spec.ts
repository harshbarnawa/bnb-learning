import {dailySet} from '../../apps/api/src/daily.ts';
import {test,expect} from '@playwright/test';
import {PrismaClient} from '@prisma/client';

const password='browser-fixture-password-123';
test('student browser journey keeps private routes, proof and premium gates honest',async({page})=>{
 const suffix=Date.now().toString(36),username='e2e_'+suffix;
 await page.goto('/');
 const sidebar=page.getByRole('complementary',{name:'Main navigation'});
 await expect(sidebar.getByRole('link',{name:'Settings'})).toHaveCount(0);
 await page.locator('header').getByRole('button',{name:'Sign in'}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog.getByRole('textbox',{name:'Email'})).toBeVisible();
 await dialog.getByRole('button',{name:'New here? Create an account'}).click();
 await dialog.getByLabel('Full name').fill('Browser Learner');
 await dialog.getByLabel('Username').fill(username);
 await dialog.getByLabel('Email').fill(username+'@example.com');
 await dialog.getByLabel('Password',{exact:true}).fill(password);
 const registerResponse=page.waitForResponse(r=>r.url().endsWith('/api/v1/auth/register')&&r.request().method()==='POST');
 await dialog.getByRole('button',{name:'Create account',exact:true}).click();
 expect((await registerResponse).status(),'registration must return HTTP 201').toBe(201);
 await expect(page.getByRole('heading',{name:'Welcome, Browser Learner.'})).toBeVisible();
 await page.getByRole('button',{name:'Check in · +1'}).click();
 await expect(page.locator('.wallet-balance')).toContainText('1');
 await sidebar.getByRole('link',{name:'Daily quiz'}).click();
 for(const [index,question] of dailySet().questions.entries()){
  await page.locator('.daily-form fieldset').nth(index).getByRole('radio').nth(question[2]).check();
 }
 await page.getByRole('button',{name:'Submit answers'}).click();
 await expect(page.getByRole('heading',{name:'Daily quiz complete'})).toBeVisible();
 await expect(page.locator('.wallet-balance')).toContainText('6');
 await page.setViewportSize({width:360,height:800});
 await page.getByRole('button',{name:'Credit notifications, unread'}).click();
 await expect(page.locator('.wallet-pop li')).toHaveCount(2);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('link',{name:'View credit history'}).click();
 await expect(page.getByRole('heading',{name:'Credit history'})).toBeVisible();
 await page.setViewportSize({width:1280,height:720});
 await sidebar.getByRole('link',{name:'XP & badges'}).click();
 await expect(page.getByRole('heading',{name:'XP & badges'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Rewards store'})).toHaveCount(0);
 await expect(sidebar.getByRole('link',{name:'Admin dashboard'})).toHaveCount(0);
 await sidebar.getByRole('link',{name:'Settings'}).click();
 await expect(page.getByRole('heading',{name:'Profile settings'})).toBeVisible();
 await page.getByLabel('Full name').fill('Browser Learner Updated');
 await page.getByRole('button',{name:'Save changes'}).click();
 await expect(page.getByText('Profile saved.')).toBeVisible();
 await sidebar.getByRole('link',{name:'Projects',exact:true}).click();
 const card=page.locator('article.project-card').filter({hasText:'React Starter Workshop'});
 await expect(card).toBeVisible();
 await card.getByRole('button',{name:'Start project'}).click();
 await expect(page.getByRole('button',{name:'Generate repository proof'})).toBeVisible();
 await page.getByRole('button',{name:'Generate repository proof'}).click();
 await expect(page.getByLabel('Enrollment proof token')).toHaveValue(/^[a-f0-9]{48}$/);
 await expect(page.getByLabel(/Latest full commit SHA/i)).toHaveCount(0);
 await expect(page.getByText(/automatically checks the latest commit/i)).toBeVisible();
 await expect(page.getByRole('heading',{name:'Task verified'})).toHaveCount(0);
 await sidebar.getByRole('link',{name:'Premium Features'}).click();
 await expect(page.getByRole('link',{name:'Subscribe to unlock'}).first()).toBeVisible();
 await page.goto('/#admin');
 await expect(page.getByRole('heading',{name:'Access denied'})).toBeVisible();
 await sidebar.getByRole('button',{name:'Sign out'}).click();
 await expect(page.locator('header').getByRole('button',{name:'Sign in'})).toBeVisible();
 await expect(sidebar.getByRole('link',{name:'Settings'})).toHaveCount(0);
});
test('admin browser shows curriculum and rejects an incomplete draft',async({page})=>{
 const suffix=Date.now().toString(36),username='e2ea_'+suffix;
 const response=await page.request.post('/api/v1/auth/register',{headers:{'x-bnb-request':'1'},data:{username,email:username+'@example.com',name:'Browser admin',password}});
 expect(response.status()).toBe(201);
 const user=(await response.json()).data;
 const db=new PrismaClient();try{await db.user.update({where:{id:user.id},data:{role:'ADMIN'}})}finally{await db.$disconnect()}
 await page.goto('/#admin');
 await expect(page.getByRole('heading',{name:'Admin dashboard'})).toBeVisible();
 await page.getByRole('button',{name:'Curriculum',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Create module'})).toBeVisible();
 const project=await (await page.request.get('/project-template.json')).json();
 project.slug+='-'+suffix;
 await page.getByLabel('Project JSON').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.getByRole('button',{name:'Import and publish'}).click();
 await expect(page.getByText('Published curriculum is read-only.',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:/Project list/}).click();
 await page.getByLabel('Module name').fill('Browser module '+suffix);
 await page.getByRole('button',{name:'Create module',exact:true}).click();
 await page.getByLabel('Project name').fill('Browser draft '+suffix);
 await page.getByRole('button',{name:'Create draft'}).click();
 await expect(page.getByRole('button',{name:'Publish curriculum'})).toBeDisabled();
 await expect(page.getByText('Add at least one phase.')).toBeVisible();
});
test('mobile menu keeps navigation usable and layout within viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 const toggle=page.getByRole('button',{name:'Toggle navigation'});
 await expect(toggle).toBeVisible();
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await page.getByRole('complementary',{name:'Main navigation'}).getByRole('link',{name:'Projects',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Project library'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);
});

test('home example, sidebar and project discovery work together',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Increase count'}).click();
 await expect(page.getByLabel('Counter value')).toHaveText('1');
 await page.getByRole('button',{name:'Toggle sidebar'}).click();
 await expect(page.getByRole('complementary')).toBeHidden();
 await page.getByRole('button',{name:/React basics/}).click();
 await page.getByLabel('Filter levels').selectOption('BASIC');
 await page.getByText('View curriculum',{exact:true}).click();
 await expect(page.getByText('Create and publish a React starter')).toBeVisible();
 await page.getByLabel('Filter plans').selectOption('PLUS');
 await expect(page.getByText('No published projects match your search.')).toBeVisible();
 await page.getByRole('button',{name:'Reset filters'}).click();
 await expect(page.locator('article.project-card')).toHaveCount(1);
});

test('attribution, subscriptions and availability of configured providers',async({page})=>{
 await page.route('**/api/v1/auth/options',route=>route.fulfill({json:{data:{google:true,github:true,email:true}}}));
 await page.goto('/#subscriptions');
 await expect(page.getByRole('link',{name:'Developed by Harsh Barnawa'})).toHaveAttribute('href','https://harshbarnawa.in');
 await expect(page.getByText(/₹199/)).toBeVisible();
 await expect(page.getByText(/₹399/)).toBeVisible();
 await page.locator('header').getByRole('button',{name:'Sign in'}).click();
 await expect(page.getByText('Continue with Google')).toHaveAttribute('href','/api/v1/auth/google/start');
 await expect(page.getByText('Continue with GitHub')).toHaveAttribute('href','/api/v1/auth/github/start');
 await page.getByText('Forgot password?').click();
 await expect(page.getByText('Send reset link')).toBeVisible();
});

test('final task displays the actual completion receipt and a dismissible one-time reward popup',async({page})=>{
 const suffix=Date.now().toString(36),username='e2e_finish_'+suffix;
 const signed=await page.request.post('/api/v1/auth/register',{headers:{'x-bnb-request':'1'},data:{username,email:username+'@example.com',name:'Finisher',password}});
 expect(signed.status()).toBe(201);
 const user=(await signed.json()).data;
 const joined=await page.request.post('/api/v1/projects/portfolio/enroll',{headers:{'x-bnb-request':'1'}});
 expect(joined.ok()).toBeTruthy();
 const id=(await joined.json()).data.id,base='/api/v1/enrollments/'+id;
 const roadmap=(await (await page.request.get(base)).json()).data;
 const tasks=roadmap.version.phases.flatMap((p:{tasks:{id:string;xp:number}[]})=>p.tasks);
 expect(tasks).toHaveLength(5);
 const db=new PrismaClient(),repoId='e2e-repo-'+suffix,sha='a'.repeat(40);
 try{
  await db.repositoryProof.create({data:{enrollmentId:id,token:'proof-'+suffix,repositoryId:repoId,repositoryFullName:'example/portfolio'}});
  await db.taskCompletion.createMany({data:tasks.slice(0,4).map((t:{id:string;xp:number})=>({enrollmentId:id,taskId:t.id,repositoryId:repoId,commitSha:sha,xp:t.xp,credits:0}))});
  // Simulate external GitHub success in the disposable database, not a live learner account.
  await page.route('**'+base+'/tasks/'+tasks[4].id+'/verify',async route=>{
   await db.$transaction([
    db.taskCompletion.create({data:{enrollmentId:id,taskId:tasks[4].id,repositoryId:repoId,commitSha:sha,xp:tasks[4].xp,credits:1}}),
    db.creditEvent.create({data:{userId:user.id,sourceKey:'project:'+id,delta:1}})
   ]);
   await route.fulfill({json:{data:{status:'VERIFIED'}}});
  });
  await page.goto('/#learning/'+id);
  await expect(page.getByRole('heading',{name:'Connect your contact links',exact:true})).toBeVisible();
  await expect(page.getByRole('dialog',{name:'Congratulations!'})).toHaveCount(0);
  await page.getByRole('button',{name:'Verify task',exact:true}).click();
  const popup=page.getByRole('dialog',{name:'Congratulations!'});
  await expect(popup).toBeVisible();
  await expect(popup.getByText('+100',{exact:true})).toBeVisible();
  await expect(popup.getByText('+1',{exact:true})).toBeVisible();
  await expect(popup.getByText('Badge unlocked:')).toBeVisible();
  await popup.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(popup).toHaveCount(0);
  await expect(page.getByText('✓ Completed',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'Project completed!'})).toBeVisible();
  await expect(popup).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'View achievement'}).click();
  await expect(popup).toBeVisible();
  expect(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
 }finally{await db.$disconnect();}
});
