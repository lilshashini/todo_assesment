from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, Column, String, Text, Date, Numeric, DateTime, ForeignKey, CheckConstraint, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from datetime import datetime, timedelta, date
from typing import Optional, List
import uuid
import os
from dotenv import load_dotenv

load_dotenv()

# ============= DATABASE CONFIGURATION =============
DATABASE_URL = os.getenv("DATABASE_URL")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    try:
        # We only create tables if they don't exist, we do NOT drop them.
        Base.metadata.create_all(bind=engine)
        print("✅ Database initialized successfully (tables preserved if existing)")
    except Exception as e:
        print(f"Error initializing database: {e}")

app = FastAPI(title="DayDone API", description="Work tracking and task management API")

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============= DATABASE MODELS (SQLAlchemy) =============
class User(Base):
    __tablename__ = "users"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    avatar_url = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "name": self.name,
            "email": self.email,
            "avatar_url": self.avatar_url,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }

class WorkLog(Base):
    __tablename__ = "work_logs"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    date = Column(Date, nullable=False)
    hours_worked = Column(Numeric(precision=5, scale=2), default=0, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "date": self.date.isoformat() if isinstance(self.date, date) else self.date,
            "hours_worked": float(self.hours_worked),
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }

class Task(Base):
    __tablename__ = "tasks"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    work_log_id = Column(UUID(as_uuid=True), ForeignKey("work_logs.id"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    task_name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String, default="Started", nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (
        CheckConstraint("status IN ('Started', 'In Progress', 'Finished', 'Pending', 'On Hold')"),
    )
    
    def to_dict(self):
        return {
            "id": str(self.id),
            "work_log_id": str(self.work_log_id),
            "user_id": str(self.user_id),
            "task_name": self.task_name,
            "description": self.description,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }

# Initialize database on startup
init_db()

# ============= USER ENDPOINTS =============
@app.post("/api/users")
async def create_user(name: str, email: str, avatar_url: Optional[str] = None, db: Session = Depends(get_db)):
    """Create a new user"""
    # Check if email already exists
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    new_user = User(name=name, email=email, avatar_url=avatar_url)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user.to_dict()

@app.get("/api/users")
async def get_users(db: Session = Depends(get_db)):
    """Get all users"""
    users = db.query(User).all()
    return [user.to_dict() for user in users]

@app.get("/api/users/{user_id}")
async def get_user(user_id: str, db: Session = Depends(get_db)):
    """Get a specific user"""
    user = db.query(User).filter(User.id == uuid.UUID(user_id)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user.to_dict()

@app.delete("/api/users/{user_id}")
async def delete_user(user_id: str, db: Session = Depends(get_db)):
    """Delete a user"""
    user_uuid = uuid.UUID(user_id)
    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    db.delete(user)
    db.commit()
    return {"deleted": True}

# ============= WORK LOG ENDPOINTS =============
@app.post("/api/work-logs")
async def create_work_log(user_id: str, date: str, hours_worked: float, notes: Optional[str] = None, db: Session = Depends(get_db)):
    """Create or update a work log"""
    user_uuid = uuid.UUID(user_id)
    log_date = datetime.fromisoformat(date).date()
    
    # Check if user exists
    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Check if work log already exists for this date
    existing_log = db.query(WorkLog).filter(
        WorkLog.user_id == user_uuid,
        WorkLog.date == log_date
    ).first()
    
    if existing_log:
        existing_log.hours_worked = hours_worked
        existing_log.notes = notes
    else:
        existing_log = WorkLog(
            user_id=user_uuid,
            date=log_date,
            hours_worked=hours_worked,
            notes=notes
        )
        db.add(existing_log)
    
    db.commit()
    db.refresh(existing_log)
    return existing_log.to_dict()

@app.get("/api/work-logs/{user_id}")
async def get_work_logs(user_id: str, start_date: Optional[str] = None, end_date: Optional[str] = None, db: Session = Depends(get_db)):
    """Get work logs for a user"""
    user_uuid = uuid.UUID(user_id)
    
    query = db.query(WorkLog).filter(WorkLog.user_id == user_uuid)
    
    if start_date and end_date:
        start = datetime.fromisoformat(start_date).date()
        end = datetime.fromisoformat(end_date).date()
        query = query.filter(WorkLog.date >= start, WorkLog.date <= end)
    
    logs = query.all()
    return [log.to_dict() for log in logs]

# ============= TASK ENDPOINTS =============
@app.post("/api/tasks")
async def create_task(user_id: str, work_log_id: str, task_name: str, description: Optional[str] = None, status: str = "Started", db: Session = Depends(get_db)):
    """Create a task"""
    user_uuid = uuid.UUID(user_id)
    work_log_uuid = uuid.UUID(work_log_id)
    
    # Validate status
    valid_statuses = ['Started', 'In Progress', 'Finished', 'Pending', 'On Hold']
    if status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {valid_statuses}")
    
    # Check if work log exists
    work_log = db.query(WorkLog).filter(WorkLog.id == work_log_uuid).first()
    if not work_log:
        raise HTTPException(status_code=404, detail="Work log not found")
    
    new_task = Task(
        work_log_id=work_log_uuid,
        user_id=user_uuid,
        task_name=task_name,
        description=description,
        status=status
    )
    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    return new_task.to_dict()

@app.put("/api/tasks/{task_id}")
async def update_task(task_id: str, task_name: Optional[str] = None, description: Optional[str] = None, status: Optional[str] = None, db: Session = Depends(get_db)):
    """Update a task"""
    task_uuid = uuid.UUID(task_id)
    task = db.query(Task).filter(Task.id == task_uuid).first()
    
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    if task_name:
        task.task_name = task_name
    if description is not None:
        task.description = description
    if status:
        valid_statuses = ['Started', 'In Progress', 'Finished', 'Pending', 'On Hold']
        if status not in valid_statuses:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {valid_statuses}")
        task.status = status
    
    task.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(task)
    return task.to_dict()

@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: str, db: Session = Depends(get_db)):
    """Delete a task"""
    task_uuid = uuid.UUID(task_id)
    task = db.query(Task).filter(Task.id == task_uuid).first()
    
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    db.delete(task)
    db.commit()
    return {"deleted": True}

@app.get("/api/tasks/{user_id}")
async def get_tasks(user_id: str, date: Optional[str] = None, db: Session = Depends(get_db)):
    """Get tasks for a user"""
    user_uuid = uuid.UUID(user_id)
    
    query = db.query(Task).filter(Task.user_id == user_uuid)
    
    if date:
        task_date = datetime.fromisoformat(date).date()
        # Get work logs for the specific date
        work_logs = db.query(WorkLog).filter(
            WorkLog.user_id == user_uuid,
            WorkLog.date == task_date
        ).all()
        work_log_ids = [wl.id for wl in work_logs]
        query = query.filter(Task.work_log_id.in_(work_log_ids))
    
    tasks = query.all()
    return [task.to_dict() for task in tasks]

# ============= STATS ENDPOINTS =============
@app.get("/api/stats/{user_id}")
async def get_user_stats(user_id: str, db: Session = Depends(get_db)):
    """Get user statistics"""
    user_uuid = uuid.UUID(user_id)
    
    # Get user
    user = db.query(User).filter(User.id == user_uuid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get today's work log
    today = date.today()
    today_log = db.query(WorkLog).filter(
        WorkLog.user_id == user_uuid,
        WorkLog.date == today
    ).first()
    
    # Get today's completed tasks
    completed_tasks = 0
    total_tasks = 0
    if today_log:
        tasks = db.query(Task).filter(Task.work_log_id == today_log.id).all()
        total_tasks = len(tasks)
        completed_tasks = len([t for t in tasks if t.status == "Finished"])
    
    percentage = (completed_tasks / total_tasks * 100) if total_tasks > 0 else 0
    
    # Calculate streaks
    work_logs = db.query(WorkLog).filter(WorkLog.user_id == user_uuid).order_by(WorkLog.date.desc()).all()
    
    current_streak = calculate_streak(work_logs)
    longest_streak = get_longest_streak(work_logs)
    month_streak = get_month_streak(work_logs)
    
    return {
        "user_id": user_id,
        "today_progress": {
            "completed": completed_tasks,
            "total": total_tasks,
            "percentage": percentage
        },
        "streak": {
            "current": current_streak,
            "longest": longest_streak,
            "this_month": month_streak
        }
    }

def calculate_streak(logs: List[WorkLog]) -> int:
    """Calculate current streak"""
    if not logs:
        return 0
    
    streak = 0
    today = date.today()
    
    for log in logs:
        if (today - log.date).days == streak and float(log.hours_worked) > 0:
            streak += 1
        else:
            break
    
    return streak

def get_longest_streak(logs: List[WorkLog]) -> int:
    """Get longest streak"""
    if not logs:
        return 0
    
    sorted_logs = sorted(logs, key=lambda x: x.date)
    longest = 0
    current = 0
    last_date = None
    
    for log in sorted_logs:
        if last_date is None or (log.date - last_date).days == 1:
            if float(log.hours_worked) > 0:
                current += 1
        else:
            longest = max(longest, current)
            current = 0 if float(log.hours_worked) == 0 else 1
        
        last_date = log.date
    
    return max(longest, current)

def get_month_streak(logs: List[WorkLog]) -> int:
    """Get this month's streak"""
    now = date.today()
    month_logs = [l for l in logs if l.date.month == now.month and l.date.year == now.year]
    month_logs.sort(key=lambda x: x.date, reverse=True)
    
    streak = 0
    
    for log in month_logs:
        if (now - log.date).days == streak and float(log.hours_worked) > 0:
            streak += 1
        else:
            break
    
    return streak

# ============= LEADERBOARD ENDPOINTS =============
@app.get("/api/leaderboard")
async def get_leaderboard(period: str = "week", db: Session = Depends(get_db)):
    """Get leaderboard (week/month/all)"""
    today = date.today()
    
    if period == "week":
        start_date = today - timedelta(days=today.weekday())
    elif period == "month":
        start_date = today.replace(day=1)
    else:
        start_date = date(1900, 1, 1)
    
    # Get all users
    users = db.query(User).all()
    
    # Calculate total hours per user for the period
    user_hours = {}
    for user in users:
        work_logs = db.query(WorkLog).filter(
            WorkLog.user_id == user.id,
            WorkLog.date >= start_date
        ).all()
        
        total_hours = sum(float(log.hours_worked) for log in work_logs)
        user_hours[str(user.id)] = {
            "name": user.name,
            "avatar": user.avatar_url,
            "hours": total_hours
        }
    
    # Sort by hours and create leaderboard
    leaderboard = []
    for rank, (user_id, data) in enumerate(sorted(user_hours.items(), key=lambda x: x[1]["hours"], reverse=True), 1):
        leaderboard.append({
            "rank": rank,
            "user_id": user_id,
            "user_name": data["name"],
            "total_hours": data["hours"],
            "avatar": data["avatar"]
        })
    
    return leaderboard

# ============= CONTRIBUTION GRAPH ENDPOINTS =============
@app.get("/api/contribution/{user_id}")
async def get_contribution(user_id: str, year: Optional[int] = None, db: Session = Depends(get_db)):
    """Get contribution data for contribution graph"""
    if year is None:
        year = date.today().year
    
    user_uuid = uuid.UUID(user_id)
    work_logs = db.query(WorkLog).filter(WorkLog.user_id == user_uuid).all()
    
    contributions = {}
    for log in work_logs:
        if log.date.year == year:
            contributions[log.date.isoformat()] = float(log.hours_worked)
    
    return {
        "year": year,
        "user_id": user_id,
        "data": contributions
    }

# ============= HEALTH CHECK =============
@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "database": "PostgreSQL",
        "timestamp": datetime.utcnow().isoformat()
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
