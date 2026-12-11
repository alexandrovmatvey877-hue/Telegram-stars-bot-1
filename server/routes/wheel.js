const express = require("express");

const router = express.Router();

const wheelController =
require("../controllers/wheelController");
const adminGuard =
require("../middleware/security/adminGuard");


// ======================
// ПОЛУЧИТЬ ПРИЗЫ
// ======================

router.get(
"/prizes",
wheelController.getPrizes
);


// ======================
// КРУТИТЬ РУЛЕТКУ
// ======================

router.post(
"/spin",
wheelController.spin
);


// ======================
// ИНФОРМАЦИЯ ПОЛЬЗОВАТЕЛЯ
// ======================

router.get(
"/info/:telegram_id",
wheelController.getInfo
);


// ======================
// ВСЯ РУЛЕТКА
// ======================

router.get(
"/",
wheelController.getWheel
);


// ======================
// КУПИТЬ ПОПЫТКУ
// ======================

router.post(
"/buy",
wheelController.buySpin
);


// ======================
// АДМИНКА
// ======================


// История выигрышей

router.get(
"/admin/history",
adminGuard,
wheelController.getHistory
);


// Статистика призов

router.get(
"/admin/stats",
adminGuard,
wheelController.getPrizeStats
);

router.get(
"/admin/prizes",
adminGuard,
wheelController.adminGetPrizes
);


router.post(
"/admin/prizes",
adminGuard,
wheelController.adminAddPrize
);


router.delete(
"/admin/prizes/:id",
adminGuard,
wheelController.adminDeletePrize
);


module.exports = router;