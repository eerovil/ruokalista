import { adminScreen, adminStatus } from "./admin-screens.ts";
import {
  requireAdmin,
  requireAdminScreen,
  requireMember,
  requireMemberScreen,
} from "./auth.ts";
import { scheduledBackup } from "./backup-scheduled.ts";
import { categoryBulkForm } from "./category-bulk.ts";
import {
  categoryAdminForm,
  categoryAdminScreen,
  categoryDeleteForm,
  categoryDeleteScreen,
} from "./category-admin.ts";
import { castReceiver } from "./cast.ts";
import {
  batchIntakeScreen,
  importBatchScreen,
  reviewBatchScreen,
} from "./batch-intake-screens.ts";
import type { Env } from "./env.ts";
import { health } from "./health.ts";
import {
  addMemberForm,
  createHouseholdForm,
  editMemberForm,
  householdListScreen,
  householdScreen,
  removeMemberForm,
  removeMemberInvitationForm,
  renameHouseholdForm,
} from "./household-admin.ts";
import {
  apiRename,
  ingredientsScreen,
  renameForm,
} from "./ingredient-screens.ts";
import { listIngredients } from "./ingredients.ts";
import {
  correctScreen,
  deleteIntakeJobForm,
  intakeJobImage,
  intakeJobReviewScreen,
  intakeJobStatus,
  intakeScreen,
  quickSaveScreen,
  reportIntakeFailure,
  retryIntakeJobForm,
  saveScreen,
  startIntakeJob,
} from "./intake-screens.ts";
import { maintainIntakeJobs, processIntakeQueue } from "./intake-jobs.ts";
import {
  apiListRecipes,
  apiShowRecipe,
  publicRecipeListScreen,
  recipeListScreen,
  recipeScreen,
} from "./recipes.ts";
import {
  recipeProductScreen,
  saveRecipeProductForm,
} from "./recipe-products.ts";
import {
  omitIngredientForm,
  preferredMultiplierForm,
  publishForm,
  resetCookCountForm,
} from "./publish-screens.ts";
import {
  apiAddToCookList,
  apiCookList,
  apiRemoveFromCookList,
  apiUpdateCookList,
} from "./cook-list.ts";
import {
  addToCookListForm,
  changeListedMultiplierForm,
  cookListScreen,
  listedDishScreen,
  markCookedForm,
  removeListedForm,
} from "./cook-list-screens.ts";
import {
  apiDeleteRecipe,
  confirmDeleteScreen,
  deleteRecipeForm,
  deleteRecipeImageForm,
  editorScreen,
  saveEditForm,
  uploadRecipeImageForm,
} from "./recipe-editor.ts";
import {
  recipeImageAdminScreen,
  recipeImageConfirmScreen,
  recipeImageSplitter,
} from "./recipe-image-admin.ts";
import { cleanupRetiredRecipeImages } from "./recipe-image-lifecycle.ts";
import {
  apiAdminPutRecipeImage,
  apiAdminRecipeImage,
  apiDeleteRecipeImage,
  apiPutRecipeImage,
  apiRecipeImage,
  apiRecipeImageStatus,
} from "./recipe-images.ts";
import {
  appleIcon,
  faviconIcon,
  manifest,
  maskableIcon,
  offline,
  regularIcon192,
  regularIcon512,
  serviceWorker,
} from "./pwa.ts";
import { pantryRemoveForm, pantryScreen } from "./pantry-screens.ts";
import { Router } from "./router.ts";
import {
  currentListJson,
  productSearchJson,
  productSearchScreen,
  removeCurrentItemForm,
  removeAppRowsJson,
  removeProductForm,
  saveProductForm,
  sendShoppingListForm,
  shoppingOmitForm,
  shoppingPantryForm,
  shoppingScreen,
} from "./shopping-screens.ts";
import {
  completeSignIn,
  devSignIn,
  signInScreen,
  signOut,
  startSignIn,
} from "./signin.ts";

/**
 * The Worker. One fetch handler, one router, one Env — the whole app hangs off
 * this file. Screens and API routes get added to the table below as they land.
 *
 * Everything except /health goes through requireMember. The admin routes go
 * through requireAdmin as well, which is that same wall with one more question
 * asked after it.
 */

const router = new Router()
  .get("/health", health)
  .get("/manifest.webmanifest", manifest)
  .get("/sw.js", serviceWorker)
  .get("/offline", offline)
  .get("/favicon.svg", faviconIcon)
  .get("/icon-192.png", regularIcon192)
  .get("/icon-512.png", regularIcon512)
  .get("/icon-maskable-512.png", maskableIcon)
  .get("/apple-touch-icon.png", appleIcon)
  .get("/cast/receiver", castReceiver)
  .get("/", requireMemberScreen(cookListScreen))
  .get("/batches/:id", requireMemberScreen(listedDishScreen))
  .post("/batches/:id/multiplier", requireMemberScreen(changeListedMultiplierForm))
  .post("/batches/:id/cooked", requireMemberScreen(markCookedForm))
  .post("/batches/:id/delete", requireMemberScreen(removeListedForm))
  .get("/ostoslista", requireMemberScreen(shoppingScreen))
  .post("/ostoslista/kaappi", requireMemberScreen(shoppingPantryForm))
  .post("/ostoslista/jata-pois", requireMemberScreen(shoppingOmitForm))
  .post("/ostoslista/laheta", requireMemberScreen(sendShoppingListForm))
  .get("/ostoslista/tuote", requireMemberScreen(productSearchScreen))
  .post("/ostoslista/tuote", requireMemberScreen(saveProductForm))
  .post("/ostoslista/tuote/poista", requireMemberScreen(removeProductForm))
  .get("/ostoslista/haku", requireMember(productSearchJson))
  .get("/ostoslista/s-lista", requireMember(currentListJson))
  .post("/ostoslista/s-lista/poista", requireMember(removeCurrentItemForm))
  .post("/ostoslista/s-lista/tyhjenna", requireMember(removeAppRowsJson))
  .get("/kaappi", requireMemberScreen(pantryScreen))
  .post("/kaappi/:id/poista", requireMemberScreen(pantryRemoveForm))
  .get("/api/batches", requireMember(apiCookList))
  .post("/api/batches", requireMember(apiAddToCookList))
  .patch("/api/batches/:id", requireMember(apiUpdateCookList))
  .delete("/api/batches/:id", requireMember(apiRemoveFromCookList))
  .get("/signin", signInScreen)
  .get("/auth/google", startSignIn)
  .get("/auth/google/callback", completeSignIn)
  .post("/auth/dev-signin", devSignIn)
  .post("/auth/signout", signOut)
  .get("/recipes", requireMemberScreen(recipeListScreen))
  .get("/recipes/julkiset", requireMemberScreen(publicRecipeListScreen))
  .post("/recipes/julkaisu", requireMemberScreen(publishForm))
  .post("/recipes/kategoriat", requireMemberScreen(categoryBulkForm))
  .get("/recipes/:id", requireMemberScreen(recipeScreen))
  .get("/recipes/:id/tuote", requireMemberScreen(recipeProductScreen))
  .post("/recipes/:id/tuote", requireMemberScreen(saveRecipeProductForm))
  .get("/recipes/:id/edit", requireMemberScreen(editorScreen))
  .post("/recipes/:id", requireMemberScreen(saveEditForm))
  .post("/recipes/:id/kerroin", requireMemberScreen(preferredMultiplierForm))
  .post("/recipes/:id/pois", requireMemberScreen(omitIngredientForm))
  .post("/recipes/:id/kokattu/nollaa", requireMemberScreen(resetCookCountForm))
  .post("/recipes/:id/kokattaviin", requireMemberScreen(addToCookListForm))
  .post("/recipes/:id/image", requireMemberScreen(uploadRecipeImageForm))
  .post("/recipes/:id/image/delete", requireMemberScreen(deleteRecipeImageForm))
  .get("/recipes/:id/delete", requireMemberScreen(confirmDeleteScreen))
  .post("/recipes/:id/delete", requireMemberScreen(deleteRecipeForm))
  .delete("/api/recipes/:id", requireMember(apiDeleteRecipe))
  .get("/api/recipes/:id/image", requireMember(apiRecipeImage))
  .put("/api/recipes/:id/image", requireMember(apiPutRecipeImage))
  .delete("/api/recipes/:id/image", requireMember(apiDeleteRecipeImage))
  .get("/api/recipes/:id/image/status", requireMember(apiRecipeImageStatus))
  .get("/ingredients", requireMemberScreen(ingredientsScreen))
  // Renaming a global ingredient rewrites what every household's recipes say,
  // so it is an admin operation while reading the list is not (#143).
  .post("/ingredients/:id/rename", requireAdminScreen(renameForm))
  .patch("/api/ingredients/:id", requireAdmin(apiRename))
  .get("/intake", requireMemberScreen(intakeScreen))
  .post("/intake/correct", requireMemberScreen(correctScreen))
  .post("/intake/keskeneras", requireMemberScreen(quickSaveScreen))
  .get("/intake/imports/:id/review", requireMemberScreen(intakeJobReviewScreen))
  .post("/intake/imports/:id/retry", requireMemberScreen(retryIntakeJobForm))
  .post("/intake/imports/:id/delete", requireMemberScreen(deleteIntakeJobForm))
  .post("/api/intake/imports", requireMember(startIntakeJob))
  .post("/api/intake/failures", requireMember(reportIntakeFailure))
  .get("/api/intake/imports/:id", requireMember(intakeJobStatus))
  .get("/api/intake/imports/:id/image", requireMember(intakeJobImage))
  .post("/recipes", requireMemberScreen(saveScreen))
  .get("/api/recipes", requireMember(apiListRecipes))
  .get("/api/recipes/:id", requireMember(apiShowRecipe))
  .get("/api/ingredients", requireMember(listIngredients))
  .get("/admin", requireAdminScreen(adminScreen))
  .get("/intake/batch", requireAdminScreen(batchIntakeScreen))
  .post("/intake/batch/review", requireAdminScreen(reviewBatchScreen))
  .post("/intake/batch/import", requireAdminScreen(importBatchScreen))
  .get("/admin/kategoriat", requireAdminScreen(categoryAdminScreen))
  .post("/admin/kategoriat", requireAdminScreen(categoryAdminForm))
  // Removing a category is a GET that asks and a POST that does, like deleting
  // a recipe: the question is which recipes it would change, and that is a
  // screen rather than a dialog.
  .get("/admin/kategoriat/:slug/poista", requireAdminScreen(categoryDeleteScreen))
  .post("/admin/kategoriat/:slug/poista", requireAdminScreen(categoryDeleteForm))
  .get("/admin/households", requireAdminScreen(householdListScreen))
  .post("/admin/households", requireAdminScreen(createHouseholdForm))
  .get("/admin/households/:id", requireAdminScreen(householdScreen))
  .post("/admin/households/:id/name", requireAdminScreen(renameHouseholdForm))
  .post("/admin/households/:id/members", requireAdminScreen(addMemberForm))
  .post(
    "/admin/households/:id/invitations/:invitationId/delete",
    requireAdminScreen(removeMemberInvitationForm),
  )
  .post("/admin/households/:id/members/:memberId", requireAdminScreen(editMemberForm))
  .post(
    "/admin/households/:id/members/:memberId/delete",
    requireAdminScreen(removeMemberForm),
  )
  .get("/admin/recipe-images", requireAdminScreen(recipeImageAdminScreen))
  .get("/admin/recipe-images/confirm", requireAdminScreen(recipeImageConfirmScreen))
  .get("/admin/recipe-images/split.js", requireAdminScreen(recipeImageSplitter))
  .get("/api/admin/recipe-images/:id", requireAdmin(apiAdminRecipeImage))
  .put("/api/admin/recipe-images/:id", requireAdmin(apiAdminPutRecipeImage))
  .get("/api/admin/status", requireAdmin(adminStatus));

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return router.handle(request, env);
  },

  async scheduled(
    controller: ScheduledController,
    env: Env,
    _ctx: ExecutionContext,
  ): Promise<void> {
    try {
      await maintainIntakeJobs(env);
    } catch (error) {
      console.error(JSON.stringify({
        event: "intake.maintenance_failed",
        detail: String((error as Error)?.message ?? error),
      }));
    }
    await cleanupRetiredRecipeImages(env);
    if (controller.cron === "17 2 * * *") await scheduledBackup(controller, env);
  },

  async queue(
    batch: MessageBatch<{ jobId: string }>,
    env: Env,
  ): Promise<void> {
    await processIntakeQueue(batch, env);
  },
} satisfies ExportedHandler<Env, { jobId: string }>;
