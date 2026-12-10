import pg from 'pg'
const{Pool} = pg;
const pool = new Pool({
    connectionString :  process.env.DATABASE_URL
});
   export async function initDB() {
    //await pool.query('DROP TABLE IF EXISTS users CASCADE;');
    await pool.query(

        `CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) UNIQUE NOT NULL,
            hashedpassword TEXT NOT NULL
            
        );`
       
    );
    await pool.query(
        `CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

        title VARCHAR(100),
        completed BOOLEAN DEFAULT false
        );`
    );
    await pool.query(
        `CREATE TABLE IF NOT EXISTS notes(
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(100),
        content TEXT NOT NULL
        );`
    );
     console.log("USER TABLE CREATED!");
   }

export default pool;