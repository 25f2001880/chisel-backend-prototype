import { Router, Request, Response } from 'express'
import Project from '../models/Project'
import '../models/Issue'
import '../models/User'

const router = Router()

router.get('/projects', async (_req: Request, res: Response): Promise<void> => {
  try {
    const projects = await Project.find({}, 'projectName headOfConstruction').populate('headOfConstruction', 'username')
    res.json(projects)
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error })
  }
})

router.get('/projects/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('headOfConstruction', 'username')
      .populate('workers.worker', 'username')
      .populate({
        path: 'issues',
        populate: [
          { path: 'openedBy', select: 'username' },
          { path: 'assignedTo', select: 'username' },
          { path: 'comments.author', select: 'username' },
        ],
      })

    if (!project) {
      res.status(404).json({ message: 'Project not found' })
      return
    }

    res.json(project)
  } catch (error) {
    res.status(500).json({ message: 'Internal server error', error: String(error) })
  }
})

export default router
