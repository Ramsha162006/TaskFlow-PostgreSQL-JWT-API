import express from 'express'
import 'dotenv/config'
const PORT = 4000
const app = express()
app.use(express.json());
app.get('/',(req,res)=>{
    res.send({
        status:"SERVER IS RUNNING"
    });
});
app.listen(PORT,()=>{
    console.log(`SERVER IS RUNNING ON PORT ${PORT}`)
});

app.post('/login',async(req,res)=>{
    const{email,password} = req.body;
    try{
        const result = await pool.query('SELECT*FROM users WHERE email = $1',[email]);
        if(result.rows.length === 0){
            return res.status(401).json({error:"Invalid email "});
        }
        const user = result.rows[0];
        const isMatch = await bcrypt.compare(password,hashedpassword);
        if(!isMatch){
            return res.status(401).json({error:"Invalid email or password"});
        }
        const token = jwt.sign({id : user.id,email:user.email,},
            process.env.JWT_SECRET,{expiresIn:'1h'});
        res.json({message:"Login successfull!",token});

    }catch(err){
        console.log(err);
        res.status(500).json({err:"Server err"});
    }
});