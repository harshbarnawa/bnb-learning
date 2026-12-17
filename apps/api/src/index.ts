import express from 'express';
const app=express();
app.disable('x-powered-by');
app.get('/api/v1/health',(_req,res)=>res.json({data:{status:'ok',service:'bnb-api',stage:'foundation'}}));
app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Endpoint not implemented in this foundation.'}}));
const port=Number(process.env.PORT??4000);
if(!Number.isInteger(port)||port<1||port>65535) throw new Error('Invalid PORT');
app.listen(port,process.env.HOST??'127.0.0.1');
