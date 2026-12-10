# 1. PROJECT FOLDER STRUCTURE

The project folder is named `Paperless Clearance`. Open this folder in Visual Studio Code.

# 2. BACKEND SETUP AND INSTALLATION

### Step 1: Open the project in Visual Studio Code

Open Visual Studio Code and select **File → Open Folder**. Choose the `Paperless Clearance` project folder.

### Step 2: Open the terminal and create a Python virtual environment

In VS Code, open the terminal:

**Terminal → New Terminal**

Make sure the terminal is in the main project directory:

```powershell
Paperless Clearance>
```

Create the virtual environment:

```powershell
python -m venv venv
```

### Step 3: Activate the virtual environment

While still in the `Paperless Clearance` directory, run:

```powershell
.\venv\Scripts\Activate.ps1
```

If PowerShell prevents activation, run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

Then activate the environment again:

```powershell
.\venv\Scripts\Activate.ps1
```

Once activated, `(venv)` should appear at the beginning of the terminal line.

### Step 4: Navigate to the backend folder

```powershell
cd backend
```

### Step 5: Install the backend requirements

```powershell
pip install -r requirements.txt
```

Wait until the installation is complete.

### Step 6: Apply database migrations

```powershell
python manage.py migrate
```

**Important:** The project already includes a working SQLite database (`db.sqlite3`) with demonstration accounts and sample records. Do not delete, reset, or replace this database.

### Step 7: Start the backend server

```powershell
python manage.py runserver
```

The backend server should now be running at:

`http://localhost:8000`

Keep this terminal open while using the application.

# 3. FRONTEND SETUP AND INSTALLATION

### Step 1: Open a second terminal

In Visual Studio Code, select:

**Terminal → New Terminal**

Make sure the new terminal starts in the main `Paperless Clearance` project directory, not inside the backend folder.

### Step 2: Navigate to the frontend folder

```powershell
cd frontend
```

### Step 3: Install frontend dependencies

```powershell
npm install
```

Wait until the installation is complete.

### Step 4: Start the frontend development server

```powershell
npm run dev
```

The frontend should now be running at:

`http://localhost:5173`

Keep this terminal open as well.

# 4. ACCESSING THE APPLICATION

Once both the backend and frontend servers are running, open your browser and visit:

**Application Login:**  
`http://localhost:5173/login`

You can now log in using the demonstration accounts below.

# 5. DEMONSTRATION ACCOUNT CREDENTIALS

### Registrar Account

| Field | Credentials |
|---|---|
| Role | Registrar |
| Email | redota.jadecarlo.dll@gmail.com |
| Password | Admin@12345 |

### Student Accounts

| Student | Student ID | Password | Account Status |
|---|---|---|---|
| Ana Reyes | 023A-99997 | Stud12345 | Not yet activated |
| Juan Dela Cruz | Use the Student ID registered in the database | Stud12345 | Activated |

**Note:** Ana Reyes requires account activation before she can log in. Juan Dela Cruz is the activated student demonstration account.

# 6. EMAIL CONFIGURATION (OPTIONAL)

The application uses console email output by default during local development. Activation links and other email messages can be viewed in the backend terminal.

An external email service can be configured if actual email delivery is needed. This is optional for testing the application.

# 7. STOPPING THE APPLICATION

To stop the application, go to each terminal running a development server and press:

```powershell
Ctrl + C
```

# 8. STARTING THE APPLICATION AGAIN

After the initial installation, you do not need to install the dependencies or apply migrations again.

### Terminal 1: Backend

Open a terminal in the main `Paperless Clearance` folder and run:

```powershell
.\venv\Scripts\Activate.ps1
cd backend
python manage.py runserver
```

### Terminal 2: Frontend

Open another terminal in the main `Paperless Clearance` folder and run:

```powershell
cd frontend
npm run dev
```

Open the application again:

`http://localhost:5173/login`

# 9. TROUBLESHOOTING

- **Python is not recognized:** Make sure Python is installed and available in the system PATH.
- **Virtual environment activation is blocked:** Run the PowerShell execution policy command in Step 3, then activate the environment again.
- **Backend requirements are missing:** Make sure the virtual environment is activated before running `pip install -r requirements.txt`.
- **Frontend dependencies are missing:** Open the frontend terminal and run `npm install`.
- **Application cannot connect to the backend:** Make sure the backend server is running in the first terminal.
- **Application cannot be accessed:** Make sure the frontend server is running in the second terminal and use `http://localhost:5173/login`.