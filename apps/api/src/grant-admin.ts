import {PrismaClient} from '@prisma/client';

const [userId,confirm]=process.argv.slice(2);
if(!userId||confirm!=='--confirm'||! /^[a-f0-9-]{36}$/i.test(userId)){
 console.error('Usage: npm run admin:grant -w @bnb/api -- <existing-user-id> --confirm');
 process.exitCode=1;
}else{
 const db=new PrismaClient();
 try{
  const user=await db.user.update({where:{id:userId},data:{role:'ADMIN'},select:{id:true,username:true,role:true}});
  console.log('Administrator role granted to',user.username,user.id);
 }catch{console.error('Could not grant role. Confirm the target database and existing user ID.');process.exitCode=1}
 finally{await db.$disconnect()}
}
