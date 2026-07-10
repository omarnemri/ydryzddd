import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import adminRouter from "./admin";
import channelsRouter from "./channels";
import messagesRouter from "./messages";
import rolesRouter from "./roles";
import categoriesRouter from "./categories";
import usersRouter from "./users";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(adminRouter);
router.use(channelsRouter);
router.use(messagesRouter);
router.use(rolesRouter);
router.use(categoriesRouter);
router.use(usersRouter);
router.use(storageRouter);


export default router;
