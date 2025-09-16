import { Context as TelegrafContext } from 'telegraf';
import { FullUser } from '../services/db';

/**
 * Custom Telegraf context that includes our application-specific state.
 */
export interface MyContext extends TelegrafContext {
  // `state` is a Telegraf-provided property for middleware to share data.
  // We are typing it to include our user object.
  state: {
    user?: FullUser;
  };
}
