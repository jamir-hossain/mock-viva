import type { Metadata } from 'next';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Sign up · MockTalk' };

export default function RegisterPage() {
   return (
      <>
         <h1 className="text-[30px] font-bold tracking-tight lg:text-[28px]">
            Create your account
         </h1>
         <p className="mt-2 mb-5 text-muted-foreground">
            Practise your viva or interview out loud.
         </p>
         <RegisterForm />
      </>
   );
}
