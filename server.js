import jwt from 'jsonwebtoken';
import cors from 'cors';
import express from 'express'
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import pool,{initDB} from './db.js'
import { GoogleGenAI } from '@google/genai';
const ai = new GoogleGenAI({
    apiKey : process.env.GEMINI_API_KEY
});
const app = express()
app.use(cors());
app.use(express.json());
function verifyToken(req,res,next){
    const token = req.headers.authorization?.split(' ')[1];
    if(!token){
        return res.status(401).json({error:"Access denied,Token missing!"});
    }
    try{
        const decoded = jwt.verify(token,process.env.JWT_SECRET);
        req.user = decoded;
        next();
    }
    catch(err){
        return res.status(403).json({error:"Invalid or expired token!"});
    }
}
const PORT = 4000
app.get("/",(req,res) =>{
    res.send({
        status:"Server is running!"
    });
});
app.post('/signup',async(req,res) =>{
    
    const{name,email,password} = req.body;
    
    try{
        const hashedpassword = await bcrypt.hash(password,10);
        const result = await pool.query(
            'INSERT INTO users(name,email,hashedpassword) VALUES ($1,$2,$3) RETURNING id,name,email',
            [name,email,hashedpassword]
        );
        res.status(201).json(result.rows[0]);
    }catch(err){
        console.error(err);
        if(err.code === '23505'){
            return res.status(400).json({error:'Email already exists!'});
        }
        res.status(500).json({err:'server error'});
    }
});

app.post('/login',async(req,res) =>{
    const{email,password} = req.body;
    try{
        const result = await pool.query('SELECT*FROM users WHERE email = $1',[email]);
        if(result.rows.length === 0){
            return res.status(401).json({error:'INVALID email password'});
        }
        const user = result.rows[0];
        const isMatch = await bcrypt.compare(password,user.hashedpassword);
        if(!isMatch){
            return res.status(401).json({error:"Invalid email or password"});
        }
        const token = jwt.sign({id : user.id,
            email : user.email, 
        },
        process.env.JWT_SECRET, {expiresIn:'1h'});
        res.json({message:'Login successful',token});
    }catch(err){
        console.log(err);
        res.status(500).json({error:'Server error'});
    }
});
app.post('/tasks',verifyToken,async(req,res)=>{
    const{title} = req.body;
    if(!title){
        return res.status(400).json({error:'title is required'});
    }
    try{
    const result = await pool.query('INSERT INTO tasks(user_id,title) VALUES ($1, $2) RETURNING *',[req.user.id,title]);
    return res.status(201).json(result.rows[0]);
    }catch(err){
        console.log(err);
        res.status(500).json({error:'Server error'});
    }
});
app.get('/tasks',verifyToken,async(req,res)=>{
    try{
        const result = await pool.query(
    'SELECT * FROM tasks WHERE user_id = $1 ORDER BY id DESC',
    [req.user.id]
);

        return res.json(result.rows);
    }catch(err){
        console.log(err);
        res.status(500).json({err:'server error'});
    }
});
app.patch('/tasks/:id',verifyToken,async(req,res)=>{
    const id  = req.params.id;
    try{
        const result = await pool.query('UPDATE tasks SET completed = true WHERE id = $1 AND user_id = $2 RETURNING *',[id,req.user.id]);
        if(result.rows.length === 0){
             return res.status(404).json({ error: 'Task not found' });
        }
        return res.json(result.rows);
    }catch(err){
        console.log(err);
        res.status(500).json({err:'server error'});
    }
});
app.delete('/tasks/:id',verifyToken,async(req,res)=>{
    const id = req.params.id;
    try{
        const result = await pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *',[id,req.user.id]);
        if(result.rows.length === 0){
            return res.status(404).json({error:'Task not found'});
        }
        res.json({message:'Task deleted'});
    }catch(err){
        console.log(err);
        res.status(500).json({err:'server error'});
    }
});
app.post('/notes',verifyToken,async(req,res)=>{
    const{title,content} = req.body;
    if(!title || !content){
        return res.status(400).json({
            error:"Title and content required"
        });
    }
    try{
        const result = await pool.query('INSERT INTO notes(user_id,title,content) VALUES ($1,$2,$3) RETURNING *',
            [req.user.id,title,content]
        );
        return res.status(201).json(result.rows[0]);
    }catch(err){
        console.log(err);
        return res.status(500).json({
            error:"Server error"
        });
    }
});
app.post('/ask',verifyToken,async(req,res)=>{
    const{question} = req.body || {};
    if(!question){
        return res.status(400).json({
            error:"Question is required"
        });
    }
    try{
        const notesResult = await pool.query('SELECT title,content FROM notes WHERE user_id = $1',[req.user.id]);
        if(notesResult.rows.length === 0){
            return res.status(404).json({
                error:"Notes not found,Please add some notes first"
            });
        }
        const context = notesResult.rows.map((n,i)=>
        `Note ${i+1} (${n.title}): ${n.content}`).join('\n\n');
        const response = await ai.models.generateContent({
            model:'gemini-3.5-flash-lite',
            contents:`Answer the user's question using only
            the notes provided below.If the answer is not in the notes,
            strictly say "I could not find this in your notes."
            \n\nNotes:\n${context}\n\nQuestions:\n${question}
             `
        });
        return res.json({answer:response.text});
    }catch(err){
        console.log(err);
        return res.status(500).json({
            error:"AI generation failed!"
        });
    }
});
app.get('/notes', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notes WHERE user_id = $1 ORDER BY id DESC',
      [req.user.id]
    );
    return res.json(result.rows);
  } catch (err) {
    console.log(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/notes/:id', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM notes WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Note not found' });
    }
    return res.json({ message: 'Note deleted' });
  } catch (err) {
    console.log(err);
    return res.status(500).json({ error: 'Server error' });
  }
});

app.listen(PORT,async()=>{
    console.log(`Server is running on ${PORT}`)
    
        await initDB();
    
});
